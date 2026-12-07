import {
  BadRequestException,
  ConflictException,
  Controller,
  ServiceUnavailableException,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  Body,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createOrderSchema } from '@pk-groceries/shared';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { PrismaService } from './prisma.service';
import { calculateSubtotalPaise } from './order-pricing';
import { NotificationsService } from './notifications.service';
import {
  assertGstInvoiceReady,
  buildOrderInvoicePdf,
  getInvoiceBusinessConfig,
} from './pdf-invoice';
import {
  assertSameRequest,
  fingerprintRequest,
  isUniqueConflict,
  requireIdempotencyKey,
} from './idempotency';

@Controller('v1/orders')
@UseGuards(AuthGuard)
export class OrdersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}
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
  @Get(':id/invoice.pdf')
  async invoicePdf(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('gst') gst: string | undefined,
    @Res() res: { setHeader(name: string, value: string): void; send(body: Buffer): void },
  ) {
    const config = gst === 'true' ? assertGstInvoiceReady() : getInvoiceBusinessConfig();
    const order = await this.prisma.order.findFirst({
      where: { id, userId: user.sub },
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
  @Post(':id/cancel') async cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id, userId: user.sub },
        include: { items: true },
      });
      if (!order) throw new BadRequestException('Order not found.');
      if (!['PENDING', 'CONFIRMED'].includes(order.status) || order.paymentStatus === 'PAID')
        throw new ConflictException(
          'This order can no longer be cancelled online. Contact the store for help.',
        );
      const changed = await tx.order.updateMany({
        where: { id, userId: user.sub, status: order.status, paymentStatus: { not: 'PAID' } },
        data: { status: 'CANCELLED' },
      });
      if (changed.count !== 1)
        throw new ConflictException('Order changed while cancelling. Refresh and try again.');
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
            reason: `CUSTOMER_ORDER_CANCELLED:${user.sub}`,
            referenceId: order.orderNumber,
          },
        });
      }
      await tx.orderEvent.create({
        data: {
          orderId: id,
          status: 'CANCELLED',
          note: 'Cancelled by customer before fulfilment.',
        },
      });
      await this.notifications
        .enqueueOrderNotification({
          userId: user.sub,
          eventType: 'ORDER_CANCELLED',
          title: `Order ${order.orderNumber} cancelled`,
          body: `Your order ${order.orderNumber} has been cancelled.`,
        })
        .catch(() => null);
      return { id, status: 'CANCELLED' };
    });
  }

  @Post(':id/reorder') async reorder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id, userId: user.sub },
        include: { items: true },
      });
      if (!order) throw new BadRequestException('Order not found.');
      const cart = await tx.cart.upsert({
        where: { userId: user.sub },
        update: {},
        create: { userId: user.sub },
      });
      const added: string[] = [];
      const unavailable: string[] = [];
      for (const item of order.items) {
        const product = await tx.product.findFirst({
          where: { id: item.productId, isActive: true, isDemo: false },
        });
        let availableStock = product?.stockQty ?? 0;
        if (item.variantId) {
          const variant = await tx.productVariant.findFirst({
            where: { id: item.variantId, productId: item.productId, isActive: true },
          });
          availableStock = variant?.stockQty ?? 0;
        }
        if (!product || availableStock < 1) {
          unavailable.push(item.productName);
          continue;
        }
        const previous = await tx.cartItem.findFirst({
          where: { cartId: cart.id, productId: product.id, variantId: item.variantId },
        });
        const quantity = Math.min(availableStock, (previous?.quantity ?? 0) + item.quantity);
        if (previous) {
          await tx.cartItem.update({
            where: { id: previous.id },
            data: { quantity },
          });
        } else {
          await tx.cartItem.create({
            data: { cartId: cart.id, productId: product.id, variantId: item.variantId, quantity },
          });
        }
        added.push(product.name);
      }
      return { cartId: cart.id, added, unavailable };
    });
  }
  @Post() async create(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') headerKey: string | undefined,
    @Body() body: unknown,
  ) {
    const idempotencyKey = requireIdempotencyKey(headerKey);
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const input = parsed.data;
    const idempotencyScope = `ONLINE:${user.sub}`;
    const idempotencyHash = fingerprintRequest(input);
    const replay = await this.prisma.order.findUnique({
      where: { idempotencyScope_idempotencyKey: { idempotencyScope, idempotencyKey } },
      include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (replay) {
      assertSameRequest(replay.idempotencyHash, idempotencyHash);
      return replay;
    }
    const settings = await this.prisma.storeSettings.findUnique({ where: { id: 1 } });
    if (input.paymentMethod === 'PAY_AT_STORE' && settings?.pickupEnabled === false)
      throw new ServiceUnavailableException('Pickup is currently unavailable.');
    const requiresDelivery = input.paymentMethod !== 'PAY_AT_STORE';
    let deliveryPaise = 0;
    if (requiresDelivery) {
      const serviceable = settings?.deliveryEnabled === true;
      const pincodes = settings?.serviceablePincodes ?? [];
      if (!serviceable || pincodes.length === 0)
        throw new ServiceUnavailableException(
          'Delivery checkout is not configured yet. Please contact the store.',
        );
      if (input.paymentMethod === 'UPI_MANUAL' && !process.env.UPI_QR_IMAGE_URL)
        throw new ServiceUnavailableException('Manual UPI payment is not configured yet.');
      if (
        input.paymentMethod === 'RAZORPAY' &&
        (!process.env.RAZORPAY_KEY_ID?.trim() || !process.env.RAZORPAY_KEY_SECRET?.trim())
      ) {
        throw new ServiceUnavailableException('Razorpay online payment is not configured yet.');
      }
      deliveryPaise = settings?.deliveryChargePaise ?? 0;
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
      !(settings?.serviceablePincodes ?? []).includes(address.postalCode)
    ) {
      throw new BadRequestException('The selected pincode is not currently serviceable.');
    }
    const cart = await this.prisma.cart.findUnique({
      where: { userId: user.sub },
      include: { items: { include: { product: true, variant: true } } },
    });
    if (!cart?.items.length) {
      const completed = await this.prisma.order.findUnique({
        where: { idempotencyScope_idempotencyKey: { idempotencyScope, idempotencyKey } },
        include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
      });
      if (completed) {
        assertSameRequest(completed.idempotencyHash, idempotencyHash);
        return completed;
      }
      throw new BadRequestException('Your cart is empty.');
    }
    const unavailable = cart.items.find(({ product, variant, quantity }) => {
      if (!product.isActive || product.isDemo) return true;
      if (variant) return !variant.isActive || variant.stockQty < quantity;
      return product.stockQty < quantity;
    });
    if (unavailable)
      throw new ConflictException(`${unavailable.product.name} no longer has enough stock.`);
    const subtotalPaise = calculateSubtotalPaise(
      cart.items.map(({ product, variant, quantity }) => ({
        pricePaise: variant ? variant.pricePaise : product.pricePaise,
        quantity,
      })),
    );
    if (
      requiresDelivery &&
      settings?.freeDeliveryAbovePaise !== null &&
      settings?.freeDeliveryAbovePaise !== undefined &&
      subtotalPaise >= settings.freeDeliveryAbovePaise
    ) {
      deliveryPaise = 0;
    }
    if (requiresDelivery && subtotalPaise < (settings?.minimumOrderPaise ?? 0))
      throw new BadRequestException('Your order is below the store minimum for delivery.');
    const orderNumber = `PK-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`;
    try {
      const createdOrder = await this.prisma.$transaction(
        async (tx) => {
          let discountPaise = 0;
          let appliedCouponCode: string | null = null;
          if (input.couponCode) {
            const coupon = await tx.coupon.findUnique({
              where: { code: input.couponCode.trim().toUpperCase() },
            });
            if (!coupon || !coupon.isActive) {
              throw new BadRequestException('Coupon code is invalid or inactive.');
            }
            if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
              throw new BadRequestException('Coupon has expired.');
            }
            if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
              throw new BadRequestException('Coupon usage limit has been reached.');
            }
            if (subtotalPaise < coupon.minOrderPaise) {
              throw new BadRequestException(
                `Minimum order of ₹${(coupon.minOrderPaise / 100).toFixed(2)} required for this coupon.`,
              );
            }
            discountPaise =
              coupon.discountType === 'PERCENT'
                ? Math.floor((subtotalPaise * coupon.discountValue) / 100)
                : coupon.discountValue;
            if (coupon.maxDiscountPaise !== null) {
              discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
            }
            discountPaise = Math.min(discountPaise, subtotalPaise);
            appliedCouponCode = coupon.code;
            const updatedCoupon = await tx.coupon.updateMany({
              where: {
                id: coupon.id,
                isActive: true,
                ...(coupon.usageLimit !== null ? { usedCount: { lt: coupon.usageLimit } } : {}),
              },
              data: { usedCount: { increment: 1 } },
            });
            if (updatedCoupon.count !== 1) {
              throw new ConflictException('Coupon usage limit was just reached.');
            }
          }
          const totalPaise = subtotalPaise + deliveryPaise - discountPaise;
          if (!Number.isSafeInteger(totalPaise) || totalPaise < 0)
            throw new BadRequestException('Order total exceeds the supported amount.');
          for (const item of cart.items) {
            if (item.variantId) {
              const updatedVariant = await tx.productVariant.updateMany({
                where: {
                  id: item.variantId,
                  productId: item.productId,
                  isActive: true,
                  stockQty: { gte: item.quantity },
                },
                data: { stockQty: { decrement: item.quantity } },
              });
              if (updatedVariant.count !== 1)
                throw new ConflictException(
                  `${item.product.name} variant stock changed. Review your cart and try again.`,
                );
            } else {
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
            }
            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                variantId: item.variantId,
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
              discountPaise,
              couponCode: appliedCouponCode,
              totalPaise,
              idempotencyScope,
              idempotencyKey,
              idempotencyHash,
              ...(input.notes ? { notes: input.notes } : {}),
              items: {
                create: cart.items.map(({ product, variant, quantity }) => ({
                  productId: product.id,
                  variantId: variant?.id ?? null,
                  variantName: variant?.name ?? null,
                  productName: variant ? `${product.name} (${variant.name})` : product.name,
                  sku: variant ? variant.sku : product.sku,
                  unitPricePaise: variant ? variant.pricePaise : product.pricePaise,
                  quantity,
                  lineTotalPaise: (variant ? variant.pricePaise : product.pricePaise) * quantity,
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
      await this.notifications.enqueueOrderNotification({
        userId: user.sub,
        eventType: 'ORDER_PLACED',
        title: `Order ${createdOrder.orderNumber} placed`,
        body: `Your order of ₹${(createdOrder.totalPaise / 100).toFixed(2)} has been received.`,
      });
      return createdOrder;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException ||
        isSerializationConflict(error) ||
        isUniqueConflict(error)
      ) {
        const existing = await this.prisma.order.findUnique({
          where: { idempotencyScope_idempotencyKey: { idempotencyScope, idempotencyKey } },
          include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
        });
        if (existing) {
          assertSameRequest(existing.idempotencyHash, idempotencyHash);
          return existing;
        }
      }
      if (error instanceof ConflictException) throw error;
      if (isSerializationConflict(error)) {
        throw new ConflictException(
          'Cart or inventory changed during checkout. Review the cart and try again.',
        );
      }
      throw error;
    }
  }
}

function isSerializationConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2034';
}
