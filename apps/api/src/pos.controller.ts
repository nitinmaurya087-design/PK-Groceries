import {
  BadRequestException,
  ConflictException,
  Controller,
  Post,
  Body,
  Headers,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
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

@Controller('v1/admin/pos')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class PosController {
  constructor(private readonly prisma: PrismaService) {}
  @Post('sales')
  async sell(
    @CurrentUser() staff: AuthUser,
    @Headers('idempotency-key') headerKey: string | undefined,
    @Body() body: unknown,
  ) {
    const idempotencyKey = requireIdempotencyKey(headerKey);
    const parsed = posSaleSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const quantities = new Map<string, number>();
    for (const item of parsed.data.items) {
      const quantity = (quantities.get(item.productId) ?? 0) + item.quantity;
      if (quantity > 99)
        throw new BadRequestException('Each product quantity is limited to 99 per sale.');
      quantities.set(item.productId, quantity);
    }
    const canonicalInput = {
      items: [...quantities.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([productId, quantity]) => ({ productId, quantity })),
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
          const products = await tx.product.findMany({
            where: { id: { in: [...quantities.keys()] }, isActive: true, isDemo: false },
          });
          if (products.length !== quantities.size)
            throw new BadRequestException(
              'A product is unavailable or is still marked as demo data.',
            );
          const lines = products.map((product) => ({
            product,
            quantity: quantities.get(product.id) ?? 0,
          }));
          for (const line of lines) {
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
          const subtotalPaise = calculateSubtotalPaise(
            lines.map(({ product, quantity }) => ({ pricePaise: product.pricePaise, quantity })),
          );
          const orderNumber = `POS-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`;
          const order = await tx.order.create({
            data: {
              orderNumber,
              userId: staff.sub,
              status: 'DELIVERED',
              paymentMethod: 'CASH_AT_POS',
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
                create: lines.map(({ product, quantity }) => ({
                  productId: product.id,
                  productName: product.name,
                  sku: product.sku,
                  unitPricePaise: product.pricePaise,
                  quantity,
                  lineTotalPaise: product.pricePaise * quantity,
                })),
              },
              events: {
                create: {
                  status: 'DELIVERED',
                  actorId: staff.sub,
                  note: 'Cash sale recorded at physical store POS.',
                },
              },
            },
            include: { items: true },
          });
          for (const line of lines)
            await tx.stockMovement.create({
              data: {
                productId: line.product.id,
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
      if (isUniqueConflict(error) || isSerializationConflict(error)) {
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
