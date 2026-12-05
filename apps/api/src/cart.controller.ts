import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common';
import { addCartItemSchema } from '@pk-groceries/shared';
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
  @Delete('items') async remove(
    @CurrentUser() user: AuthUser,
    @Body() body: { productId?: string },
  ) {
    if (!body.productId) throw new BadRequestException('productId is required.');
    const cart = await this.prisma.cart.findUnique({ where: { userId: user.sub } });
    if (!cart) return { removed: false };
    const result = await this.prisma.cartItem.deleteMany({
      where: { cartId: cart.id, productId: body.productId },
    });
    return { removed: result.count > 0 };
  }
}
