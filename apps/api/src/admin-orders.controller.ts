import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles';
import { PrismaService } from './prisma.service';

const paymentSchema = z.object({
  status: z.enum(['PAID', 'FAILED']),
  note: z.string().trim().min(5).max(250),
});
const statusSchema = z.object({
  status: z.enum([
    'CONFIRMED',
    'PACKING',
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
  PACKING: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  READY_FOR_PICKUP: ['DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

@Controller('v1/admin/orders')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class AdminOrdersController {
  constructor(private readonly prisma: PrismaService) {}
  @Get() list() {
    return this.prisma.order.findMany({
      include: {
        items: true,
        user: { select: { name: true, phone: true, email: true } },
        address: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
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
    return this.prisma.$transaction(async (tx) => {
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
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id, status: order.status, paymentStatus: order.paymentStatus },
        data: { status: parsed.data.status },
      });
      if (changed.count !== 1)
        throw new ConflictException('Order changed while processing. Refresh before retrying.');
      const updated = await tx.order.findUniqueOrThrow({ where: { id } });
      if (parsed.data.status === 'CANCELLED')
        for (const item of order.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stockQty: { increment: item.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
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
    });
  }
}
