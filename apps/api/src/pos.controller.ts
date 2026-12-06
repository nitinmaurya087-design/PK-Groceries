import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { posSaleSchema } from '@pk-groceries/shared';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles';
import { PrismaService } from './prisma.service';
import { calculateSubtotalPaise } from './order-pricing';
import {
  assertSameRequest,
  fingerprintRequest,
  isUniqueConflict,
  requireIdempotencyKey,
} from './idempotency';

const openShiftSchema = z
  .object({
    openingCashPaise: z.number().int().min(0).max(100000000),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

const closeShiftSchema = z
  .object({
    closingCashPaise: z.number().int().min(0).max(100000000),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

@Controller('v1/admin/pos')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class PosController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('lookup')
  async lookupBarcodeOrSku(@Query('code') code?: string) {
    const trimmed = code?.trim() ?? '';
    if (!trimmed) throw new BadRequestException('Barcode or SKU code is required.');
    const variant = await this.prisma.productVariant.findFirst({
      where: { sku: { equals: trimmed, mode: 'insensitive' }, isActive: true },
      include: { product: { select: { id: true, name: true, isActive: true, isDemo: true } } },
    });
    if (variant && variant.product.isActive && !variant.product.isDemo) {
      return {
        kind: 'variant' as const,
        productId: variant.productId,
        variantId: variant.id,
        name: `${variant.product.name} (${variant.name})`,
        sku: variant.sku,
        pricePaise: variant.pricePaise,
        stockQty: variant.stockQty,
      };
    }
    const product = await this.prisma.product.findFirst({
      where: { sku: { equals: trimmed, mode: 'insensitive' }, isActive: true, isDemo: false },
      select: { id: true, name: true, sku: true, pricePaise: true, stockQty: true },
    });
    if (!product) throw new NotFoundException('No active product found for that barcode or SKU.');
    return {
      kind: 'product' as const,
      productId: product.id,
      variantId: null,
      name: product.name,
      sku: product.sku,
      pricePaise: product.pricePaise,
      stockQty: product.stockQty,
    };
  }

  @Get('products')
  async searchProducts(@Query('q') q?: string) {
    const query = q?.trim() ?? '';
    return this.prisma.product.findMany({
      where: {
        isActive: true,
        isDemo: false,
        ...(query
          ? {
              OR: [
                { sku: { equals: query, mode: 'insensitive' } },
                { name: { contains: query, mode: 'insensitive' } },
                { sku: { contains: query, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ stockQty: 'desc' }, { name: 'asc' }],
      take: 40,
      select: {
        id: true,
        name: true,
        sku: true,
        pricePaise: true,
        stockQty: true,
        unitLabel: true,
        variants: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          select: { id: true, name: true, sku: true, pricePaise: true, stockQty: true },
        },
      },
    });
  }

  @Get('shifts/current')
  currentShift(@CurrentUser() staff: AuthUser) {
    return this.prisma.posShift.findFirst({
      where: { staffId: staff.sub, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
    });
  }

  @Get('shifts')
  shifts() {
    return this.prisma.posShift.findMany({
      orderBy: { openedAt: 'desc' },
      take: 50,
      include: { staff: { select: { id: true, name: true, email: true } } },
    });
  }

  @Post('shifts/open')
  async openShift(@CurrentUser() staff: AuthUser, @Body() body: unknown) {
    const parsed = openShiftSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const existing = await this.prisma.posShift.findFirst({
      where: { staffId: staff.sub, status: 'OPEN' },
      select: { id: true },
    });
    if (existing) throw new ConflictException('You already have an open POS shift.');
    return this.prisma.posShift.create({
      data: {
        staffId: staff.sub,
        openingCashPaise: parsed.data.openingCashPaise,
        ...(parsed.data.notes ? { notes: parsed.data.notes } : {}),
      },
    });
  }

  @Post('shifts/close')
  async closeShift(@CurrentUser() staff: AuthUser, @Body() body: unknown) {
    const parsed = closeShiftSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const shift = await this.prisma.posShift.findFirst({
      where: { staffId: staff.sub, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
    });
    if (!shift) throw new BadRequestException('No open POS shift found to close.');

    const cashSales = await this.prisma.order.aggregate({
      where: {
        channel: 'POS',
        paymentMethod: 'CASH_AT_POS',
        paymentStatus: 'PAID',
        userId: staff.sub,
        createdAt: { gte: shift.openedAt },
      },
      _sum: { totalPaise: true },
    });
    const cashRefunds = await this.prisma.orderRefund.aggregate({
      where: {
        processedById: staff.sub,
        method: 'CASH_AT_POS',
        createdAt: { gte: shift.openedAt },
      },
      _sum: { amountPaise: true },
    });
    const expectedCashPaise =
      shift.openingCashPaise +
      (cashSales._sum.totalPaise ?? 0) -
      (cashRefunds._sum.amountPaise ?? 0);
    const variancePaise = parsed.data.closingCashPaise - expectedCashPaise;

    return this.prisma.posShift.update({
      where: { id: shift.id },
      data: {
        status: 'CLOSED',
        closingCashPaise: parsed.data.closingCashPaise,
        expectedCashPaise,
        variancePaise,
        closedAt: new Date(),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      },
    });
  }

  @Get('sales/:id/receipt')
  async receipt(@Param('id') id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, channel: 'POS' },
      include: {
        items: true,
        user: { select: { id: true, name: true } },
        refunds: true,
      },
    });
    if (!order) throw new NotFoundException('POS sale not found.');
    return {
      storeName: 'PK Groceries',
      storeLocation: 'Musafirkhana, Amethi, Uttar Pradesh',
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      cashierName: order.user.name,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      subtotalPaise: order.subtotalPaise,
      discountPaise: order.discountPaise,
      totalPaise: order.totalPaise,
      items: order.items,
      refunds: order.refunds,
    };
  }

  @Post('sales')
  async sell(
    @CurrentUser() staff: AuthUser,
    @Headers('idempotency-key') headerKey: string | undefined,
    @Body() body: unknown,
  ) {
    const idempotencyKey = requireIdempotencyKey(headerKey);
    const parsed = posSaleSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const requestedLines = new Map<
      string,
      { productId: string; variantId: string | null; quantity: number }
    >();
    for (const item of parsed.data.items) {
      const variantId = item.variantId ?? null;
      const key = `${item.productId}::${variantId ?? ''}`;
      const existing = requestedLines.get(key);
      const quantity = (existing?.quantity ?? 0) + item.quantity;
      if (quantity > 99)
        throw new BadRequestException('Each product quantity is limited to 99 per sale.');
      requestedLines.set(key, { productId: item.productId, variantId, quantity });
    }
    const paymentMethod = parsed.data.paymentMethod ?? 'CASH_AT_POS';
    const canonicalInput = {
      items: [...requestedLines.values()]
        .sort((left, right) =>
          `${left.productId}:${left.variantId ?? ''}`.localeCompare(
            `${right.productId}:${right.variantId ?? ''}`,
          ),
        )
        .map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })),
      paymentMethod,
      notes: parsed.data.notes ?? null,
    };
    const idempotencyScope = `POS:${staff.sub}`;
    const idempotencyHash = fingerprintRequest(canonicalInput);
    const replay = await this.prisma.order.findUnique({
      where: { idempotencyScope_idempotencyKey: { idempotencyScope, idempotencyKey } },
      include: { items: true },
    });
    if (replay) {
      assertSameRequest(replay.idempotencyHash, idempotencyHash);
      return replay;
    }
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const productIds = [...new Set([...requestedLines.values()].map((l) => l.productId))];
          const products = await tx.product.findMany({
            where: { id: { in: productIds }, isActive: true, isDemo: false },
            include: { variants: { where: { isActive: true } } },
          });
          if (products.length !== productIds.length)
            throw new BadRequestException(
              'A product is unavailable or is still marked as demo data.',
            );
          const productMap = new Map(products.map((p) => [p.id, p]));
          const lines = [...requestedLines.values()].map((entry) => {
            const product = productMap.get(entry.productId)!;
            const variant = entry.variantId
              ? (product.variants.find((v) => v.id === entry.variantId) ?? null)
              : null;
            if (entry.variantId && !variant) {
              throw new BadRequestException(`Selected variant for ${product.name} is unavailable.`);
            }
            return { product, variant, quantity: entry.quantity };
          });
          for (const line of lines) {
            if (line.variant) {
              const updated = await tx.productVariant.updateMany({
                where: {
                  id: line.variant.id,
                  productId: line.product.id,
                  isActive: true,
                  stockQty: { gte: line.quantity },
                },
                data: { stockQty: { decrement: line.quantity } },
              });
              if (updated.count !== 1)
                throw new BadRequestException(
                  `${line.product.name} (${line.variant.name}) does not have enough stock.`,
                );
            } else {
              const updated = await tx.product.updateMany({
                where: {
                  id: line.product.id,
                  isActive: true,
                  isDemo: false,
                  stockQty: { gte: line.quantity },
                },
                data: { stockQty: { decrement: line.quantity } },
              });
              if (updated.count !== 1)
                throw new BadRequestException(`${line.product.name} does not have enough stock.`);
            }
          }
          const subtotalPaise = calculateSubtotalPaise(
            lines.map(({ product, variant, quantity }) => ({
              pricePaise: variant?.pricePaise ?? product.pricePaise,
              quantity,
            })),
          );
          const orderNumber = `POS-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`;
          const order = await tx.order.create({
            data: {
              orderNumber,
              userId: staff.sub,
              status: 'DELIVERED',
              paymentMethod,
              paymentStatus: 'PAID',
              channel: 'POS',
              subtotalPaise,
              deliveryPaise: 0,
              discountPaise: 0,
              totalPaise: subtotalPaise,
              idempotencyScope,
              idempotencyKey,
              idempotencyHash,
              ...(parsed.data.notes ? { notes: parsed.data.notes } : {}),
              items: {
                create: lines.map(({ product, variant, quantity }) => {
                  const unitPricePaise = variant?.pricePaise ?? product.pricePaise;
                  return {
                    productId: product.id,
                    variantId: variant?.id ?? null,
                    productName: product.name,
                    variantName: variant?.name ?? null,
                    sku: variant?.sku ?? product.sku,
                    unitPricePaise,
                    quantity,
                    lineTotalPaise: unitPricePaise * quantity,
                  };
                }),
              },
              events: {
                create: {
                  status: 'DELIVERED',
                  actorId: staff.sub,
                  note: 'Sale recorded at physical store POS.',
                },
              },
            },
            include: { items: true },
          });
          for (const line of lines)
            await tx.stockMovement.create({
              data: {
                productId: line.product.id,
                variantId: line.variant?.id ?? null,
                quantity: -line.quantity,
                reason: `POS_SALE:${staff.sub}`,
                referenceId: orderNumber,
              },
            });
          return order;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        isUniqueConflict(error) ||
        isSerializationConflict(error)
      ) {
        const existing = await this.prisma.order.findUnique({
          where: { idempotencyScope_idempotencyKey: { idempotencyScope, idempotencyKey } },
          include: { items: true },
        });
        if (existing) {
          assertSameRequest(existing.idempotencyHash, idempotencyHash);
          return existing;
        }
      }
      if (isSerializationConflict(error))
        throw new ConflictException(
          'Inventory changed during the sale. Refresh the cart and retry.',
        );
      throw error;
    }
  }
}

function isSerializationConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2034';
}
