import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { substitutionProposalSchema } from '@pk-groceries/shared';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles';
import { NotificationsService } from './notifications.service';
import {
  assertGstInvoiceReady,
  buildOrderInvoicePdf,
  getInvoiceBusinessConfig,
} from './pdf-invoice';
import { PrismaService } from './prisma.service';

const paymentSchema = z.object({
  status: z.enum(['PAID', 'FAILED']),
  note: z.string().trim().min(5).max(250),
});
const statusSchema = z.object({
  status: z.enum([
    'CONFIRMED',
    'PACKING',
    'PACKED',
    'READY_FOR_PICKUP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
  ]),
  note: z.string().trim().min(3).max(250).optional(),
});
const transitions: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PACKING', 'CANCELLED'],
  PACKING: ['PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  PACKED: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  READY_FOR_PICKUP: ['DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const refundSchema = z
  .object({
    amountPaise: z.number().int().min(1).max(1000000000),
    reason: z.string().trim().min(3).max(250),
    method: z.string().trim().min(2).max(50).optional(),
    restockItems: z.boolean().default(true),
  })
  .strict();

@Controller('v1/admin/orders')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class AdminOrdersController {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}
  @Get() list() {
    return this.prisma.order.findMany({
      include: {
        items: true,
        user: { select: { name: true, phone: true, email: true } },
        address: true,
        refunds: true,
        events: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
  @Get(':id/invoice.pdf')
  async invoicePdf(
    @Param('id') id: string,
    @Query('gst') gst: string | undefined,
    @Res() res: { setHeader(name: string, value: string): void; send(body: Buffer): void },
  ) {
    const config = gst === 'true' ? assertGstInvoiceReady() : getInvoiceBusinessConfig();
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        user: { select: { name: true, phone: true, email: true } },
        address: true,
        refunds: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found.');
    const pdf = buildOrderInvoicePdf(order, config);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${order.orderNumber}.pdf"`);
    res.send(pdf);
  }
  @Patch(':id/payment') async verifyPayment(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) throw new BadRequestException('Order not found.');
    if (order.paymentStatus !== 'PENDING')
      throw new ConflictException('This payment has already been reviewed.');
    return this.prisma
      .$transaction(async (tx) => {
        const changed = await tx.order.updateMany({
          where: { id, paymentStatus: 'PENDING' },
          data: { paymentStatus: parsed.data.status },
        });
        if (changed.count !== 1)
          throw new ConflictException('This payment was reviewed by another request.');
        const updated = await tx.order.findUniqueOrThrow({ where: { id } });
        await tx.orderEvent.create({
          data: {
            orderId: id,
            actorId: actor.sub,
            status: order.status,
            note: `Payment marked ${parsed.data.status} after staff review: ${parsed.data.note}`,
          },
        });
        return updated;
      })
      .then(async (updated) => {
        await this.notifications
          ?.enqueueOrderNotification({
            userId: updated.userId,
            eventType: `PAYMENT_${parsed.data.status}`,
            title: `Payment ${parsed.data.status.toLowerCase()} for ${updated.orderNumber}`,
            body: `Your payment status for order ${updated.orderNumber} is now ${parsed.data.status}.`,
          })
          .catch(() => null);
        return updated;
      });
  }
  @Patch(':id/status') async updateStatus(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const order = await this.prisma.order.findUnique({ where: { id }, include: { items: true } });
    if (!order) throw new BadRequestException('Order not found.');
    if (!transitions[order.status]?.includes(parsed.data.status))
      throw new ConflictException(
        `Order cannot move from ${order.status} to ${parsed.data.status}.`,
      );
    if (parsed.data.status === 'DELIVERED' && order.paymentStatus !== 'PAID')
      throw new ConflictException('Verify payment before marking the order delivered.');
    if (parsed.data.status === 'CANCELLED' && order.paymentStatus === 'PAID')
      throw new ConflictException('A paid order cannot be cancelled here; handle a refund first.');
    return this.prisma
      .$transaction(async (tx) => {
        const changed = await tx.order.updateMany({
          where: { id, status: order.status, paymentStatus: order.paymentStatus },
          data: { status: parsed.data.status },
        });
        if (changed.count !== 1)
          throw new ConflictException('Order changed while processing. Refresh before retrying.');
        const updated = await tx.order.findUniqueOrThrow({ where: { id } });
        if (parsed.data.status === 'CANCELLED')
          for (const item of order.items) {
            if (item.variantId) {
              await tx.productVariant.update({
                where: { id: item.variantId },
                data: { stockQty: { increment: item.quantity } },
              });
            } else {
              await tx.product.update({
                where: { id: item.productId },
                data: { stockQty: { increment: item.quantity } },
              });
            }
            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                variantId: item.variantId,
                quantity: item.quantity,
                reason: `ORDER_CANCELLED:${actor.sub}`,
                referenceId: order.orderNumber,
              },
            });
          }
        await tx.orderEvent.create({
          data: {
            orderId: id,
            actorId: actor.sub,
            status: parsed.data.status,
            note: parsed.data.note ?? `Status changed to ${parsed.data.status} by staff.`,
          },
        });
        return updated;
      })
      .then(async (updated) => {
        await this.notifications
          ?.enqueueOrderNotification({
            userId: updated.userId,
            eventType: `ORDER_${parsed.data.status}`,
            title: `Order ${updated.orderNumber}: ${parsed.data.status.replaceAll('_', ' ')}`,
            body: `Your order ${updated.orderNumber} is now ${parsed.data.status.replaceAll('_', ' ').toLowerCase()}.`,
          })
          .catch(() => null);
        return updated;
      });
  }
  @Post(':id/refund')
  async refund(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() body: unknown) {
    const parsed = refundSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.prisma.$transaction(
      async (tx) => {
        const order = await tx.order.findUnique({
          where: { id },
          include: { items: true, refunds: true },
        });
        if (!order) throw new BadRequestException('Order not found.');
        if (!['PAID', 'REFUNDED'].includes(order.paymentStatus))
          throw new ConflictException('Only paid orders can be refunded.');
        const alreadyRefunded = order.refunds.reduce((sum, r) => sum + r.amountPaise, 0);
        if (alreadyRefunded + parsed.data.amountPaise > order.totalPaise)
          throw new BadRequestException('Refund amount exceeds remaining paid order total.');
        const method = parsed.data.method ?? order.paymentMethod;
        const refundRecord = await tx.orderRefund.create({
          data: {
            orderId: id,
            amountPaise: parsed.data.amountPaise,
            reason: parsed.data.reason,
            method,
            restockItems: parsed.data.restockItems,
            processedById: actor.sub,
          },
        });
        const totalRefunded = alreadyRefunded + parsed.data.amountPaise;
        if (totalRefunded >= order.totalPaise) {
          await tx.order.update({
            where: { id },
            data: { paymentStatus: 'REFUNDED', status: 'CANCELLED' },
          });
          if (parsed.data.restockItems && order.status !== 'CANCELLED') {
            for (const item of order.items) {
              if (item.variantId) {
                await tx.productVariant.update({
                  where: { id: item.variantId },
                  data: { stockQty: { increment: item.quantity } },
                });
              } else {
                await tx.product.update({
                  where: { id: item.productId },
                  data: { stockQty: { increment: item.quantity } },
                });
              }
              await tx.stockMovement.create({
                data: {
                  productId: item.productId,
                  variantId: item.variantId,
                  quantity: item.quantity,
                  reason: `ORDER_REFUND:${actor.sub}`,
                  referenceId: refundRecord.id,
                },
              });
            }
          }
        }
        await tx.orderEvent.create({
          data: {
            orderId: id,
            actorId: actor.sub,
            status: totalRefunded >= order.totalPaise ? 'CANCELLED' : order.status,
            note: `Refund of ₹${(parsed.data.amountPaise / 100).toFixed(2)} recorded: ${parsed.data.reason}`,
          },
        });
        await this.notifications
          ?.enqueueOrderNotification({
            userId: order.userId,
            eventType: 'ORDER_REFUNDED',
            title: `Refund recorded for ${order.orderNumber}`,
            body: `A refund of ₹${(parsed.data.amountPaise / 100).toFixed(2)} has been recorded for order ${order.orderNumber}.`,
          })
          .catch(() => null);
        return refundRecord;
      },
      { isolationLevel: 'Serializable' },
    );
  }

  @Patch(':id/picking')
  async updatePicking(
    @CurrentUser() actor: AuthUser,
    @Param('id') orderId: string,
    @Body() body: unknown,
  ) {
    const schema = z.object({
      items: z
        .array(
          z.object({
            orderItemId: z.string().cuid(),
            pickedQty: z.number().int().min(0).max(1000),
          }),
        )
        .min(1),
      markPacked: z.boolean().optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });
      if (!order) throw new NotFoundException('Order not found.');
      for (const entry of parsed.data.items) {
        const line = order.items.find((i) => i.id === entry.orderItemId);
        if (!line) throw new BadRequestException('Order item does not belong to this order.');
        if (entry.pickedQty > line.quantity) {
          throw new BadRequestException('Picked quantity cannot exceed ordered quantity.');
        }
        await tx.orderItem.update({
          where: { id: line.id },
          data: { pickedQty: entry.pickedQty },
        });
      }
      if (parsed.data.markPacked) {
        await tx.order.update({ where: { id: orderId }, data: { status: 'PACKED' } });
        await tx.orderEvent.create({
          data: {
            orderId,
            actorId: actor.sub,
            status: 'PACKED',
            note: 'Order picking and packing checklist completed.',
          },
        });
      }
      return tx.order.findUnique({
        where: { id: orderId },
        include: { items: true, substitutions: true },
      });
    });
  }

  @Post(':id/substitutions')
  async proposeSubstitution(
    @CurrentUser() actor: AuthUser,
    @Param('id') orderId: string,
    @Body() body: unknown,
  ) {
    const parsed = substitutionProposalSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });
      if (!order) throw new NotFoundException('Order not found.');
      const line = order.items.find((i) => i.id === parsed.data.orderItemId);
      if (!line) throw new NotFoundException('Order item not found.');
      const subProd = await tx.product.findUnique({
        where: { id: parsed.data.substituteProductId },
        include: { variants: true },
      });
      if (!subProd || !subProd.isActive || subProd.isDemo) {
        throw new BadRequestException('Substitute product is unavailable.');
      }
      const subVariant = parsed.data.substituteVariantId
        ? subProd.variants.find((v) => v.id === parsed.data.substituteVariantId && v.isActive)
        : null;
      const unitPrice = subVariant ? subVariant.pricePaise : subProd.pricePaise;
      const priceDeltaPaise = unitPrice * parsed.data.quantity - line.lineTotalPaise;
      const subName = subVariant ? `${subProd.name} (${subVariant.name})` : subProd.name;
      const proposal = await tx.orderSubstitution.create({
        data: {
          orderId,
          orderItemId: line.id,
          originalProductName: line.productName,
          substituteProductId: subProd.id,
          substituteVariantId: parsed.data.substituteVariantId ?? null,
          substituteName: subName,
          quantity: parsed.data.quantity,
          priceDeltaPaise,
          reason: parsed.data.reason,
          requestedByUserId: actor.sub,
        },
      });
      await tx.orderEvent.create({
        data: {
          orderId,
          actorId: actor.sub,
          status: order.status,
          note: `Proposed substitution for ${line.productName}: ${subName} (awaiting customer approval)`,
        },
      });
      return proposal;
    });
  }
}
