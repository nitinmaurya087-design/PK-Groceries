import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { inventoryBatchSchema } from '@pk-groceries/shared';
import { z } from 'zod';
import { allocateFefoBatches } from './batch-fefo';
import { AuthGuard } from './auth/auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles';
import { AuthUser, CurrentUser } from './auth/current-user';
import { PrismaService } from './prisma.service';
const adjustmentSchema = z.object({
  delta: z
    .number()
    .int()
    .min(-100000)
    .max(100000)
    .refine((value) => value !== 0),
  reason: z.string().trim().min(3).max(120),
  variantId: z.string().cuid().optional(),
});

@Controller('v1/admin/inventory')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class InventoryController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('low-stock') async lowStock() {
    const products = await this.prisma.product.findMany({
      where: { isActive: true, isDemo: false },
      select: { id: true, name: true, sku: true, stockQty: true, lowStockAt: true, isDemo: true },
      orderBy: { stockQty: 'asc' },
    });
    return products.filter((product) => product.stockQty <= product.lowStockAt);
  }
  @Get('movements')
  movements() {
    return this.prisma.stockMovement.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { product: { select: { id: true, name: true, sku: true } } },
    });
  }
  @Get('valuation')
  async valuation() {
    const products = await this.prisma.product.findMany({
      where: { isActive: true, isDemo: false },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        sku: true,
        stockQty: true,
        lowStockAt: true,
        purchaseReceiptLines: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { unitCostPaise: true, createdAt: true },
        },
      },
    });
    const items = products.map((product) => {
      const latestCost = product.purchaseReceiptLines[0]?.unitCostPaise ?? null;
      const valuationPaise = latestCost !== null ? product.stockQty * latestCost : null;
      return {
        id: product.id,
        name: product.name,
        sku: product.sku,
        stockQty: product.stockQty,
        lowStockAt: product.lowStockAt,
        lastUnitCostPaise: latestCost,
        valuationPaise,
      };
    });
    const totalValuedPaise = items.reduce((sum, item) => sum + (item.valuationPaise ?? 0), 0);
    const valuedProductCount = items.filter((item) => item.valuationPaise !== null).length;
    return {
      totalValuedPaise,
      valuedProductCount,
      unvaluedProductCount: items.length - valuedProductCount,
      items,
    };
  }
  @Patch(':id') async adjust(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = adjustmentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const { delta, reason, variantId } = parsed.data;
    return this.prisma.$transaction(async (tx) => {
      if (variantId) {
        const changed = await tx.productVariant.updateMany({
          where: {
            id: variantId,
            productId: id,
            isActive: true,
            ...(delta < 0 ? { stockQty: { gte: -delta } } : {}),
          },
          data: { stockQty: { increment: delta } },
        });
        if (!changed.count)
          throw new BadRequestException('Variant not found or stock cannot be reduced below zero.');
        const [variant] = await Promise.all([
          tx.productVariant.findUniqueOrThrow({
            where: { id: variantId },
            select: { id: true, productId: true, name: true, stockQty: true },
          }),
          tx.stockMovement.create({
            data: {
              productId: id,
              variantId,
              quantity: delta,
              reason: `ADMIN:${actor.sub}:${reason}`,
            },
          }),
        ]);
        return variant;
      }
      const changed = await tx.product.updateMany({
        where: { id, isActive: true, ...(delta < 0 ? { stockQty: { gte: -delta } } : {}) },
        data: { stockQty: { increment: delta } },
      });
      if (!changed.count)
        throw new BadRequestException('Product not found or stock cannot be reduced below zero.');
      const [product] = await Promise.all([
        tx.product.findUniqueOrThrow({
          where: { id },
          select: { id: true, name: true, stockQty: true },
        }),
        tx.stockMovement.create({
          data: { productId: id, quantity: delta, reason: `ADMIN:${actor.sub}:${reason}` },
        }),
      ]);
      return product;
    });
  }

  @Get('batches')
  async listBatches(
    @Query('nearExpiryDays') nearExpiryDays?: string,
    @Query('expiredOnly') expiredOnly?: string,
    @Query('productId') productId?: string,
  ) {
    const now = new Date();
    const days = nearExpiryDays ? Math.max(1, Math.min(365, Number(nearExpiryDays) || 30)) : null;
    const cutoff = days ? new Date(now.getTime() + days * 86_400_000) : null;
    return this.prisma.inventoryBatch.findMany({
      where: {
        ...(productId ? { productId } : {}),
        ...(expiredOnly === 'true'
          ? { expiryDate: { lte: now } }
          : cutoff
            ? { expiryDate: { lte: cutoff, gt: now }, remainingQty: { gt: 0 } }
            : {}),
      },
      orderBy: [{ expiryDate: 'asc' }, { purchaseDate: 'asc' }],
      take: 150,
      include: { product: { select: { id: true, name: true, sku: true } } },
    });
  }

  @Post('batches')
  async createBatch(@CurrentUser() actor: AuthUser, @Body() body: unknown) {
    const parsed = inventoryBatchSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.inventoryBatch.create({
        data: {
          productId: parsed.data.productId,
          variantId: parsed.data.variantId ?? null,
          batchNumber: parsed.data.batchNumber,
          purchaseOrderId: parsed.data.purchaseOrderId ?? null,
          supplierId: parsed.data.supplierId ?? null,
          receivedQty: parsed.data.receivedQty,
          remainingQty: parsed.data.receivedQty,
          costPaise: parsed.data.costPaise ?? null,
          expiryDate: parsed.data.expiryDate ? new Date(parsed.data.expiryDate) : null,
          notes: parsed.data.notes ?? null,
        },
      });
      if (parsed.data.variantId) {
        await tx.productVariant.update({
          where: { id: parsed.data.variantId },
          data: { stockQty: { increment: parsed.data.receivedQty } },
        });
      } else {
        await tx.product.update({
          where: { id: parsed.data.productId },
          data: { stockQty: { increment: parsed.data.receivedQty } },
        });
      }
      await tx.stockMovement.create({
        data: {
          productId: parsed.data.productId,
          variantId: parsed.data.variantId ?? null,
          batchId: batch.id,
          quantity: parsed.data.receivedQty,
          reason: `BATCH_RECEIPT:${actor.sub}:${parsed.data.batchNumber}`,
        },
      });
      return batch;
    });
  }

  @Patch('batches/:id/quarantine')
  async quarantineBatch(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const isQuarantined =
      body && typeof body === 'object' && 'isQuarantined' in body
        ? Boolean(body.isQuarantined)
        : true;
    const existing = await this.prisma.inventoryBatch.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Inventory batch not found.');
    const updated = await this.prisma.inventoryBatch.update({
      where: { id },
      data: { isQuarantined },
    });
    await this.prisma.auditLog.create({
      data: {
        actorId: actor.sub,
        action: isQuarantined ? 'BATCH_QUARANTINED' : 'BATCH_UNQUARANTINED',
        entityType: 'InventoryBatch',
        entityId: id,
      },
    });
    return updated;
  }

  @Post('batches/fefo-deduct')
  async fefoDeduct(@CurrentUser() actor: AuthUser, @Body() body: unknown) {
    const schema = z.object({
      productId: z.string().cuid(),
      variantId: z.string().cuid().nullable().optional(),
      quantity: z.number().int().min(1).max(10000),
      reason: z.string().trim().min(3).max(120),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.prisma.$transaction(async (tx) => {
      const batches = await tx.inventoryBatch.findMany({
        where: {
          productId: parsed.data.productId,
          variantId: parsed.data.variantId ?? null,
          remainingQty: { gt: 0 },
        },
      });
      let allocations;
      try {
        allocations = allocateFefoBatches(batches, parsed.data.quantity);
      } catch (err) {
        throw new BadRequestException(err instanceof Error ? err.message : 'FEFO error');
      }
      for (const alloc of allocations) {
        await tx.inventoryBatch.update({
          where: { id: alloc.batchId },
          data: { remainingQty: alloc.remainingAfter },
        });
        await tx.stockMovement.create({
          data: {
            productId: parsed.data.productId,
            variantId: parsed.data.variantId ?? null,
            batchId: alloc.batchId,
            quantity: -alloc.deductQty,
            reason: `FEFO:${actor.sub}:${parsed.data.reason}`,
          },
        });
      }
      return { allocations };
    });
  }

  @Get('alerts')
  async stockAlerts(@Query('severity') severity?: string) {
    const now = new Date();
    const nearCutoff = new Date(now.getTime() + 30 * 86_400_000);
    const [products, batches] = await Promise.all([
      this.prisma.product.findMany({
        where: { isActive: true, isDemo: false },
        select: { id: true, name: true, sku: true, stockQty: true, lowStockAt: true },
        orderBy: { stockQty: 'asc' },
      }),
      this.prisma.inventoryBatch.findMany({
        where: { remainingQty: { gt: 0 }, expiryDate: { not: null, lte: nearCutoff } },
        include: { product: { select: { id: true, name: true, sku: true } } },
        orderBy: { expiryDate: 'asc' },
      }),
    ]);
    const outOfStock = products.filter((p) => p.stockQty <= 0);
    const lowStock = products.filter((p) => p.stockQty > 0 && p.stockQty <= p.lowStockAt);
    const expiredBatches = batches.filter((b) => b.expiryDate && b.expiryDate <= now);
    const nearExpiryBatches = batches.filter((b) => b.expiryDate && b.expiryDate > now);
    if (severity === 'critical') return { outOfStock, expiredBatches };
    if (severity === 'warning') return { lowStock, nearExpiryBatches };
    return { outOfStock, lowStock, expiredBatches, nearExpiryBatches };
  }
}
