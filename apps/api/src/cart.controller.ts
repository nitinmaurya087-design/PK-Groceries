import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { addCartItemSchema, setCartItemSchema } from '@pk-groceries/shared';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { PrismaService } from './prisma.service';

@Controller('v1/cart')
@UseGuards(AuthGuard)
export class CartController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const cart = await this.prisma.cart.upsert({
      where: { userId: user.sub },
      update: {},
      create: { userId: user.sub },
      include: { items: { include: { product: true, variant: true } } },
    });
    return {
      id: cart.id,
      items: cart.items.map(({ product, variant, ...item }) => ({
        ...item,
        product: {
          id: product.id,
          name: variant ? `${product.name} (${variant.name})` : product.name,
          pricePaise: variant ? variant.pricePaise : product.pricePaise,
          unitLabel: variant ? variant.name : product.unitLabel,
          stockQty: variant ? variant.stockQty : product.stockQty,
          isDemo: product.isDemo,
        },
        variant: variant
          ? {
              id: variant.id,
              name: variant.name,
              sku: variant.sku,
              pricePaise: variant.pricePaise,
              stockQty: variant.stockQty,
            }
          : null,
      })),
    };
  }

  @Post('items')
  async add(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = addCartItemSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const variantId = parsed.data.variantId ?? null;
    const product = await this.prisma.product.findFirst({
      where: { id: parsed.data.productId, isActive: true },
    });
    if (!product) throw new BadRequestException('Product is unavailable.');
    if (product.isDemo)
      throw new BadRequestException(
        'This demo listing cannot be added to an order until the store verifies it.',
      );

    let availableStock = product.stockQty;
    if (variantId) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: variantId, productId: product.id, isActive: true },
      });
      if (!variant) throw new BadRequestException('Selected product variant is unavailable.');
      availableStock = variant.stockQty;
    }
    if (availableStock < 1)
      throw new BadRequestException('This product is currently out of stock.');

    const cart = await this.prisma.cart.upsert({
      where: { userId: user.sub },
      update: {},
      create: { userId: user.sub },
    });
    const previous = await this.prisma.cartItem.findFirst({
      where: { cartId: cart.id, productId: product.id, variantId },
    });
    const quantity = (previous?.quantity ?? 0) + parsed.data.quantity;
    if (quantity > availableStock)
      throw new BadRequestException('The requested quantity exceeds current stock.');

    if (previous) {
      return this.prisma.cartItem.update({
        where: { id: previous.id },
        data: { quantity },
      });
    }
    return this.prisma.cartItem.create({
      data: { cartId: cart.id, productId: product.id, variantId, quantity },
    });
  }

  @Patch('items')
  async setQuantity(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = setCartItemSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const { productId, quantity } = parsed.data;
    const variantId = parsed.data.variantId ?? null;
    const cart = await this.prisma.cart.findUnique({ where: { userId: user.sub } });
    if (!cart) throw new BadRequestException('Your cart is empty.');
    if (quantity === 0) {
      await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id, productId, variantId } });
      return { productId, variantId, quantity: 0 };
    }
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isActive: true, isDemo: false },
    });
    if (!product) {
      throw new BadRequestException('Product is unavailable.');
    }
    let availableStock = product.stockQty;
    if (variantId) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: variantId, productId, isActive: true },
      });
      if (!variant) throw new BadRequestException('Selected product variant is unavailable.');
      availableStock = variant.stockQty;
    }
    if (availableStock < quantity)
      throw new BadRequestException(
        'Product is unavailable or the quantity exceeds current stock.',
      );

    const existing = await this.prisma.cartItem.findFirst({
      where: { cartId: cart.id, productId, variantId },
    });
    if (existing) {
      return this.prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity },
      });
    }
    return this.prisma.cartItem.create({
      data: { cartId: cart.id, productId, variantId, quantity },
    });
  }

  @Delete('items')
  async remove(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = setCartItemSchema.pick({ productId: true, variantId: true }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const cart = await this.prisma.cart.findUnique({ where: { userId: user.sub } });
    if (!cart) return { removed: false };
    const result = await this.prisma.cartItem.deleteMany({
      where: {
        cartId: cart.id,
        productId: parsed.data.productId,
        ...(parsed.data.variantId !== undefined ? { variantId: parsed.data.variantId } : {}),
      },
    });
    return { removed: result.count > 0 };
  }
}
