import { createHash, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { CurrentUser, AuthUser } from './auth/current-user';
import { Roles } from './auth/roles';
import { RolesGuard } from './auth/roles.guard';
import { PrismaService } from './prisma.service';

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().trim().max(max).nullable().optional(),
  );

const optionalEmail = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z.string().trim().email().max(254).nullable().optional(),
);

const supplierInput = z
  .object({
    name: z.string().trim().min(2).max(120),
    phone: optionalTrimmed(30),
    email: optionalEmail,
    notes: optionalTrimmed(1000),
  })
  .strict();

const supplierUpdateInput = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: optionalTrimmed(30),
    email: optionalEmail,
    notes: optionalTrimmed(1000),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, 'At least one field is required.');

const orderUpdateInput = z
  .object({
    notes: optionalTrimmed(1000),
    lines: z
      .array(
        z
          .object({
            productId: z.string().min(1),
            orderedQuantity: z.number().int().min(1).max(100000),
          })
          .strict(),
      )
      .min(1)
      .max(200)
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      !data.lines || new Set(data.lines.map((line) => line.productId)).size === data.lines.length,
    'A product may appear only once per purchase order.',
  )
  .refine((data) => Object.keys(data).length > 0, 'At least one field is required.');
const orderInput = z
  .object({
    supplierId: z.string().min(1),
    notes: z.string().trim().max(1000).optional().nullable(),
    lines: z
      .array(
        z
          .object({
            productId: z.string().min(1),
            orderedQuantity: z.number().int().min(1).max(100000),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict()
  .refine(
    (data) => new Set(data.lines.map((line) => line.productId)).size === data.lines.length,
    'A product may appear only once per purchase order.',
  );
const receiptInput = z
  .object({
    lines: z
      .array(
        z
          .object({
            purchaseOrderLineId: z.string().min(1),
            receivedQuantity: z.number().int().min(1).max(100000),
            damagedQuantity: z.number().int().min(0).max(100000).default(0),
            unitCostPaise: z.number().int().min(0).max(100000000),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict()
  .refine(
    (data) => data.lines.every((line) => line.damagedQuantity <= line.receivedQuantity),
    'Damaged quantity cannot exceed received quantity.',
  )
  .refine(
    (data) =>
      new Set(data.lines.map((line) => line.purchaseOrderLineId)).size === data.lines.length,
    'A purchase order line may appear only once per receipt.',
  );
const supplierPaymentInput = z
  .object({
    purchaseOrderId: z.string().min(1).optional().nullable(),
    amountPaise: z.number().int().min(1).max(1000000000),
    method: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER']).default('BANK_TRANSFER'),
    reference: optionalTrimmed(120),
    notes: optionalTrimmed(1000),
  })
  .strict();

const purchaseReturnInput = z
  .object({
    reason: z.string().trim().min(3).max(200),
    notes: optionalTrimmed(1000),
    lines: z
      .array(
        z
          .object({
            purchaseOrderLineId: z.string().min(1),
            quantity: z.number().int().min(1).max(100000),
            unitCostPaise: z.number().int().min(0).max(100000000),
            deductFromStock: z.boolean().default(true),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict()
  .refine(
    (data) =>
      new Set(data.lines.map((line) => line.purchaseOrderLineId)).size === data.lines.length,
    'A purchase order line may appear only once per return.',
  );

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException(result.error.flatten());
  return result.data;
}

@Controller('v1/admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class PurchasesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('suppliers')
  suppliers() {
    return this.prisma.supplier.findMany({
      orderBy: { name: 'asc' },
      take: 200,
      include: { _count: { select: { purchases: true, payments: true, returns: true } } },
    });
  }
  @Get('suppliers/reports')
  async supplierReports() {
    const suppliers = await this.prisma.supplier.findMany({
      orderBy: { name: 'asc' },
      take: 200,
      include: {
        purchases: {
          include: {
            receipts: { include: { lines: true } },
          },
        },
        payments: { select: { amountPaise: true } },
        returns: { include: { lines: true } },
      },
    });
    return suppliers.map((s) => {
      const totalReceivedPaise = s.purchases.reduce(
        (sum, po) =>
          sum +
          po.receipts.reduce(
            (rSum, r) =>
              rSum + r.lines.reduce((lSum, l) => lSum + l.receivedQuantity * l.unitCostPaise, 0),
            0,
          ),
        0,
      );
      const totalReturnedPaise = s.returns.reduce(
        (sum, ret) => sum + ret.lines.reduce((lSum, l) => lSum + l.quantity * l.unitCostPaise, 0),
        0,
      );
      const totalPaidPaise = s.payments.reduce((sum, p) => sum + p.amountPaise, 0);
      return {
        id: s.id,
        name: s.name,
        isActive: s.isActive,
        purchaseCount: s.purchases.length,
        totalReceivedPaise,
        totalReturnedPaise,
        totalPaidPaise,
        outstandingBalancePaise: totalReceivedPaise - totalReturnedPaise - totalPaidPaise,
      };
    });
  }
  @Get('suppliers/:id/payments')
  async supplierPayments(@Param('id') id: string) {
    const existing = await this.prisma.supplier.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new NotFoundException('Supplier not found.');
    return this.prisma.supplierPayment.findMany({
      where: { supplierId: id },
      orderBy: { paidAt: 'desc' },
      take: 100,
      include: { purchaseOrder: { select: { id: true, reference: true } } },
    });
  }
  @Post('suppliers/:id/payments')
  async recordSupplierPayment(
    @CurrentUser() actor: AuthUser,
    @Param('id') supplierId: string,
    @Body() body: unknown,
  ) {
    const data = parse(supplierPaymentInput, body);
    const supplier = await this.prisma.supplier.findUnique({
      where: { id: supplierId },
      select: { id: true },
    });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    if (data.purchaseOrderId) {
      const po = await this.prisma.purchaseOrder.findFirst({
        where: { id: data.purchaseOrderId, supplierId },
        select: { id: true },
      });
      if (!po) throw new BadRequestException('Purchase order does not belong to this supplier.');
    }
    return this.prisma.supplierPayment.create({
      data: {
        supplierId,
        ...(data.purchaseOrderId ? { purchaseOrderId: data.purchaseOrderId } : {}),
        amountPaise: data.amountPaise,
        method: data.method,
        ...(data.reference !== undefined ? { reference: data.reference } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        recordedById: actor.sub,
      },
      include: { purchaseOrder: { select: { id: true, reference: true } } },
    });
  }
  @Get('suppliers/:id')
  async supplierDetail(@Param('id') id: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
      include: {
        purchases: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
            receipts: { include: { lines: true } },
          },
        },
      },
    });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    return supplier;
  }
  @Post('suppliers')
  async createSupplier(@Body() body: unknown) {
    const data = parse(supplierInput, body);
    return this.prisma.supplier.create({
      data: {
        name: data.name,
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
    });
  }
  @Patch('suppliers/:id')
  async updateSupplier(@Param('id') id: string, @Body() body: unknown) {
    const data = parse(supplierUpdateInput, body);
    const existing = await this.prisma.supplier.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new NotFoundException('Supplier not found.');
    return this.prisma.supplier.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
      include: { _count: { select: { purchases: true } } },
    });
  }
  @Get('purchases')
  purchases(@Query('status') status?: string, @Query('supplierId') supplierId?: string) {
    const validStatus = ['OPEN', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'].includes(
      status ?? '',
    )
      ? (status as 'OPEN' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED')
      : undefined;
    return this.prisma.purchaseOrder.findMany({
      where: {
        ...(validStatus ? { status: validStatus } : {}),
        ...(supplierId ? { supplierId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        supplier: { select: { id: true, name: true, isActive: true } },
        lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
        receipts: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            createdAt: true,
            receivedById: true,
            lines: {
              include: { product: { select: { id: true, name: true, sku: true } } },
            },
          },
        },
      },
    });
  }
  @Get('purchases/:id')
  async purchaseDetail(@Param('id') id: string) {
    const purchase = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: { select: { id: true, name: true, phone: true, email: true, isActive: true } },
        lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
        receipts: {
          orderBy: { createdAt: 'desc' },
          include: {
            lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
          },
        },
      },
    });
    if (!purchase) throw new NotFoundException('Purchase order not found.');
    const receiptIds = purchase.receipts.map((receipt) => receipt.id);
    const movements =
      receiptIds.length > 0
        ? await this.prisma.stockMovement.findMany({
            where: { referenceId: { in: receiptIds }, reason: 'PURCHASE_RECEIPT' },
            orderBy: { createdAt: 'desc' },
            include: { product: { select: { id: true, name: true, sku: true } } },
          })
        : [];
    return { ...purchase, movements };
  }
  @Post('purchases')
  async createPurchase(@CurrentUser() actor: AuthUser, @Body() body: unknown) {
    const data = parse(orderInput, body);
    const products = await this.prisma.product.findMany({
      where: { id: { in: data.lines.map((line) => line.productId) }, isDemo: false },
      select: { id: true },
    });
    if (products.length !== data.lines.length)
      throw new BadRequestException(
        'Each purchase line must reference an existing verified product.',
      );
    if (!(await this.prisma.supplier.findFirst({ where: { id: data.supplierId, isActive: true } })))
      throw new BadRequestException('Active supplier not found.');
    const reference = 'PO-' + randomUUID();
    return this.prisma.purchaseOrder.create({
      data: {
        supplierId: data.supplierId,
        reference,
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        createdById: actor.sub,
        lines: { create: data.lines },
      },
      include: {
        lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
        supplier: { select: { id: true, name: true } },
      },
    });
  }
  @Patch('purchases/:id')
  async updatePurchase(@Param('id') id: string, @Body() body: unknown) {
    const data = parse(orderUpdateInput, body);
    const existing = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!existing) throw new NotFoundException('Purchase order not found.');
    if (existing.status !== 'OPEN')
      throw new BadRequestException('Only open purchase orders can be edited.');
    if (data.lines) {
      const products = await this.prisma.product.findMany({
        where: { id: { in: data.lines.map((line) => line.productId) }, isDemo: false },
        select: { id: true },
      });
      if (products.length !== data.lines.length)
        throw new BadRequestException(
          'Each purchase line must reference an existing verified product.',
        );
    }
    return this.prisma.$transaction(async (tx) => {
      if (data.lines) {
        await tx.purchaseOrderLine.deleteMany({ where: { purchaseOrderId: id } });
      }
      return tx.purchaseOrder.update({
        where: { id },
        data: {
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
          ...(data.lines ? { lines: { create: data.lines } } : {}),
        },
        include: {
          supplier: { select: { id: true, name: true, isActive: true } },
          lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
          receipts: { select: { id: true, createdAt: true, lines: true } },
        },
      });
    });
  }
  @Post('purchases/:id/cancel')
  async cancelPurchase(@Param('id') id: string) {
    const updated = await this.prisma.purchaseOrder.updateMany({
      where: { id, status: 'OPEN' },
      data: { status: 'CANCELLED' },
    });
    if (!updated.count) {
      const existing = await this.prisma.purchaseOrder.findUnique({
        where: { id },
        select: { id: true, status: true },
      });
      if (!existing) throw new NotFoundException('Purchase order not found.');
      throw new BadRequestException('Only open purchase orders with no receipts can be cancelled.');
    }
    return this.prisma.purchaseOrder.findUniqueOrThrow({
      where: { id },
      include: {
        supplier: { select: { id: true, name: true, isActive: true } },
        lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
        receipts: { select: { id: true, createdAt: true, lines: true } },
      },
    });
  }
  @Post('purchases/:id/returns')
  async createReturn(
    @CurrentUser() actor: AuthUser,
    @Param('id') purchaseOrderId: string,
    @Body() body: unknown,
  ) {
    const data = parse(purchaseReturnInput, body);
    return this.prisma.$transaction(
      async (tx) => {
        const purchase = await tx.purchaseOrder.findUnique({
          where: { id: purchaseOrderId },
          include: { lines: { include: { returnLines: true } } },
        });
        if (!purchase || !['PARTIALLY_RECEIVED', 'RECEIVED'].includes(purchase.status)) {
          throw new BadRequestException(
            'Purchase returns are only allowed for partially or fully received orders.',
          );
        }
        const lineMap = new Map(purchase.lines.map((line) => [line.id, line]));
        for (const reqLine of data.lines) {
          const poLine = lineMap.get(reqLine.purchaseOrderLineId);
          if (!poLine)
            throw new BadRequestException('Return lines must belong to this purchase order.');
          const alreadyReturned = poLine.returnLines.reduce((sum, rl) => sum + rl.quantity, 0);
          if (alreadyReturned + reqLine.quantity > poLine.receivedQuantity) {
            throw new BadRequestException(
              'Return quantity exceeds the received quantity on this purchase line.',
            );
          }
        }
        const created = await tx.purchaseReturn.create({
          data: {
            purchaseOrderId,
            supplierId: purchase.supplierId,
            reason: data.reason,
            ...(data.notes !== undefined ? { notes: data.notes } : {}),
            createdById: actor.sub,
            lines: {
              create: data.lines.map((reqLine) => ({
                purchaseOrderLineId: reqLine.purchaseOrderLineId,
                productId: lineMap.get(reqLine.purchaseOrderLineId)!.productId,
                quantity: reqLine.quantity,
                unitCostPaise: reqLine.unitCostPaise,
                deductFromStock: reqLine.deductFromStock,
              })),
            },
          },
          include: {
            lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
          },
        });
        for (const reqLine of data.lines) {
          if (reqLine.deductFromStock) {
            const poLine = lineMap.get(reqLine.purchaseOrderLineId)!;
            const changed = await tx.product.updateMany({
              where: { id: poLine.productId, stockQty: { gte: reqLine.quantity } },
              data: { stockQty: { decrement: reqLine.quantity } },
            });
            if (changed.count !== 1) {
              throw new BadRequestException(
                'Insufficient sellable stock on hand to return this quantity.',
              );
            }
            await tx.stockMovement.create({
              data: {
                productId: poLine.productId,
                quantity: -reqLine.quantity,
                reason: 'PURCHASE_RETURN',
                referenceId: created.id,
              },
            });
          }
        }
        return created;
      },
      { isolationLevel: 'Serializable' },
    );
  }
  @Post('purchases/:id/receive')
  async receive(
    @CurrentUser() actor: AuthUser,
    @Param('id') purchaseOrderId: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: unknown,
  ) {
    if (!key || !/^[A-Za-z0-9._:-]{8,128}$/.test(key))
      throw new BadRequestException('A valid Idempotency-Key header is required.');
    const data = parse(receiptInput, body);
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ purchaseOrderId, data }))
      .digest('hex');
    const previous = await this.prisma.purchaseReceipt.findUnique({
      where: { idempotencyKey: key },
      include: { lines: true },
    });
    if (previous) {
      if (previous.requestHash !== requestHash)
        throw new ConflictException(
          'Idempotency key was already used with a different receipt payload.',
        );
      return previous;
    }
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const purchase = await tx.purchaseOrder.findUnique({
            where: { id: purchaseOrderId },
            include: { lines: true },
          });
          if (!purchase || ['CANCELLED', 'RECEIVED'].includes(purchase.status))
            throw new BadRequestException('Purchase order is unavailable for receiving.');
          const requested = new Map(data.lines.map((line) => [line.purchaseOrderLineId, line]));
          const orderLines = purchase.lines.filter((line) => requested.has(line.id));
          if (orderLines.length !== requested.size)
            throw new BadRequestException('Receipt lines must belong to this purchase order.');
          for (const line of orderLines) {
            const receiptLine = requested.get(line.id)!;
            if (line.receivedQuantity + receiptLine.receivedQuantity > line.orderedQuantity)
              throw new BadRequestException(
                'Receipt quantity exceeds the outstanding purchase quantity.',
              );
          }
          const created = await tx.purchaseReceipt.create({
            data: {
              purchaseOrderId,
              idempotencyKey: key,
              requestHash,
              receivedById: actor.sub,
              lines: {
                create: data.lines.map((line) => ({
                  receivedQuantity: line.receivedQuantity,
                  damagedQuantity: line.damagedQuantity ?? 0,
                  unitCostPaise: line.unitCostPaise,
                  product: {
                    connect: {
                      id: purchase.lines.find((item) => item.id === line.purchaseOrderLineId)!
                        .productId,
                    },
                  },
                  purchaseOrderLine: { connect: { id: line.purchaseOrderLineId } },
                })),
              },
            },
            include: { lines: true },
          });
          for (const line of orderLines) {
            const receiptLine = requested.get(line.id)!;
            const accepted = receiptLine.receivedQuantity - receiptLine.damagedQuantity;
            await tx.purchaseOrderLine.update({
              where: { id: line.id },
              data: {
                receivedQuantity: { increment: receiptLine.receivedQuantity },
                lastUnitCostPaise: receiptLine.unitCostPaise,
              },
            });
            if (accepted > 0) {
              await tx.product.update({
                where: { id: line.productId },
                data: { stockQty: { increment: accepted } },
              });
              await tx.stockMovement.create({
                data: {
                  productId: line.productId,
                  quantity: accepted,
                  reason: 'PURCHASE_RECEIPT',
                  referenceId: created.id,
                },
              });
            }
          }
          const allLines = await tx.purchaseOrderLine.findMany({
            where: { purchaseOrderId },
            select: { orderedQuantity: true, receivedQuantity: true },
          });
          const status = allLines.every((line) => line.receivedQuantity >= line.orderedQuantity)
            ? 'RECEIVED'
            : 'PARTIALLY_RECEIVED';
          await tx.purchaseOrder.update({ where: { id: purchaseOrderId }, data: { status } });
          return created;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      const replay = await this.prisma.purchaseReceipt.findUnique({
        where: { idempotencyKey: key },
        include: { lines: true },
      });
      if (replay) {
        if (replay.requestHash !== requestHash)
          throw new ConflictException(
            'Idempotency key was already used with a different receipt payload.',
          );
        return replay;
      }
      throw error;
    }
  }
}
