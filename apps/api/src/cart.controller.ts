import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Patch,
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
  @Get() async get(@CurrentUser() user: AuthUser) {
    const cart = await this.prisma.cart.upsert({
      where: { userId: user.sub },
      update: {},
      create: { userId: user.sub },
      include: { items: { include: { product: true } } },
    });
    return {
      id: cart.id,
      items: cart.items.map(({ product, ...item }) => ({
        ...item,
        product: {
          id: product.id,
          name: product.name,
          pricePaise: product.pricePaise,
          unitLabel: product.unitLabel,
          stockQty: product.stockQty,
          isDemo: product.isDemo,
        },
      })),
    };
  }
  @Post('items') async add(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = addCartItemSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const product = await this.prisma.product.findFirst({
      where: { id: parsed.data.productId, isActive: true },
    });
    if (!product) throw new BadRequestException('Product is unavailable.');
    if (product.isDemo)
      throw new BadRequestException(
        'This demo listing cannot be added to an order until the store verifies it.',
      );
    if (product.stockQty < 1)
      throw new BadRequestException('This product is currently out of stock.');
    const cart = await this.prisma.cart.upsert({
      where: { userId: user.sub },
      update: {},
      create: { userId: user.sub },
    });
    const previous = await this.prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId: product.id } },
    });
    const quantity = (previous?.quantity ?? 0) + parsed.data.quantity;
    if (quantity > product.stockQty)
      throw new BadRequestException('The requested quantity exceeds current stock.');
    return this.prisma.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId: product.id } },
      update: { quantity },
      create: { cartId: cart.id, productId: product.id, quantity },
    });
  }
  @Patch('items') async setQuantity(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = setCartItemSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const { productId, quantity } = parsed.data;
    const cart = await this.prisma.cart.findUnique({ where: { userId: user.sub } });
    if (!cart) throw new BadRequestException('Your cart is empty.');
    if (quantity === 0) {
      await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id, productId } });
      return { productId, quantity: 0 };
    }
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isActive: true, isDemo: false },
    });
    if (!product || product.stockQty < quantity)
      throw new BadRequestException(
        'Product is unavailable or the quantity exceeds current stock.',
      );
    return this.prisma.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      update: { quantity },
      create: { cartId: cart.id, productId, quantity },
    });
  }
  @Delete('items') async remove(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = setCartItemSchema.pick({ productId: true }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const cart = await this.prisma.cart.findUnique({ where: { userId: user.sub } });
    if (!cart) return { removed: false };
    const result = await this.prisma.cartItem.deleteMany({
      where: { cartId: cart.id, productId: parsed.data.productId },
    });
    return { removed: result.count > 0 };
  }
}
