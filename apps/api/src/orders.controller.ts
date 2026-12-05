import {
  BadRequestException,
  ConflictException,
  Controller,
  ServiceUnavailableException,
  Get,
  Param,
  Post,
  Body,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createOrderSchema } from '@pk-groceries/shared';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { PrismaService } from './prisma.service';
import { calculateSubtotalPaise } from './order-pricing';

@Controller('v1/orders')
@UseGuards(AuthGuard)
export class OrdersController {
  constructor(private readonly prisma: PrismaService) {}
  @Get() list(@CurrentUser() user: AuthUser) {
    return this.prisma.order.findMany({
      where: { userId: user.sub },
      include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }
  @Get(':id') get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.prisma.order.findFirst({
      where: { id, userId: user.sub },
      include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
    });
  }
  @Post() async create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const input = parsed.data;
    const requiresDelivery = input.paymentMethod !== 'PAY_AT_STORE';
    let deliveryPaise = 0;
    if (requiresDelivery) {
      const serviceable = (process.env.DELIVERY_ENABLED ?? 'false').toLowerCase() === 'true';
      const pincodes = (process.env.DELIVERY_PINCODES ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      if (!serviceable || pincodes.length === 0)
        throw new ServiceUnavailableException(
          'Delivery checkout is not configured yet. Please contact the store.',
        );
      if (input.paymentMethod === 'UPI_MANUAL' && !process.env.UPI_QR_IMAGE_URL)
        throw new ServiceUnavailableException('Manual UPI payment is not configured yet.');
      deliveryPaise = Number(process.env.DELIVERY_CHARGE_PAISE ?? '0');
      if (!Number.isSafeInteger(deliveryPaise) || deliveryPaise < 0)
        throw new ServiceUnavailableException('Store delivery settings are invalid.');
    }
    const address = input.addressId
      ? await this.prisma.address.findFirst({ where: { id: input.addressId, userId: user.sub } })
      : null;
    if (requiresDelivery && !address)
      throw new BadRequestException('Choose a saved delivery address.');
    if (
      address &&
      requiresDelivery &&
      !(process.env.DELIVERY_PINCODES ?? '')
        .split(',')
        .map((value) => value.trim())
        .includes(address.postalCode)
    ) {
      throw new BadRequestException('The selected pincode is not currently serviceable.');
    }
    const cart = await this.prisma.cart.findUnique({
      where: { userId: user.sub },
      include: { items: { include: { product: true } } },
    });
    if (!cart?.items.length) throw new BadRequestException('Your cart is empty.');
    const unavailable = cart.items.find(
      ({ product, quantity }) => !product.isActive || product.isDemo || product.stockQty < quantity,
    );
    if (unavailable)
      throw new ConflictException(`${unavailable.product.name} no longer has enough stock.`);
    const subtotalPaise = calculateSubtotalPaise(
      cart.items.map(({ product, quantity }) => ({ pricePaise: product.pricePaise, quantity })),
    );
    if (!Number.isSafeInteger(subtotalPaise + deliveryPaise))
      throw new BadRequestException('Order total exceeds the supported amount.');
    const orderNumber = `PK-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`;
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          for (const item of cart.items) {
            const updated = await tx.product.updateMany({
              where: {
                id: item.productId,
                isActive: true,
                isDemo: false,
                stockQty: { gte: item.quantity },
              },
              data: { stockQty: { decrement: item.quantity } },
            });
            if (updated.count !== 1)
              throw new ConflictException(
                `${item.product.name} stock changed. Review your cart and try again.`,
              );
            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                quantity: -item.quantity,
                reason: 'ONLINE_ORDER',
                referenceId: orderNumber,
              },
            });
          }
          const order = await tx.order.create({
            data: {
              orderNumber,
              userId: user.sub,
              addressId: address?.id ?? null,
              paymentMethod: input.paymentMethod,
              paymentStatus: 'PENDING',
              status: 'PENDING',
              channel: 'ONLINE',
              subtotalPaise,
              deliveryPaise,
              discountPaise: 0,
              totalPaise: subtotalPaise + deliveryPaise,
              ...(input.notes ? { notes: input.notes } : {}),
              items: {
                create: cart.items.map(({ product, quantity }) => ({
                  productId: product.id,
                  productName: product.name,
                  sku: product.sku,
                  unitPricePaise: product.pricePaise,
                  quantity,
                  lineTotalPaise: product.pricePaise * quantity,
                })),
              },
              events: {
                create: { status: 'PENDING', note: 'Order placed; payment is not yet verified.' },
              },
            },
            include: { items: true, events: true },
          });
          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
          return order;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      throw error;
    }
  }
}
