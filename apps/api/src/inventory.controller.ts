import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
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
    const { delta, reason } = parsed.data;
    return this.prisma.$transaction(async (tx) => {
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
}
