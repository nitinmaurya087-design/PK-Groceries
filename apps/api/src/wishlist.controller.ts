import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { PrismaService } from './prisma.service';

const wishlistInput = z.object({ productId: z.string().cuid() }).strict();

@Controller('v1/wishlist')
@UseGuards(AuthGuard)
export class WishlistController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.prisma.wishlistItem.findMany({
      where: { userId: user.sub },
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          include: { category: { select: { name: true, slug: true, isActive: true } } },
        },
      },
    });
  }

  @Post()
  async add(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = wishlistInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const product = await this.prisma.product.findFirst({
      where: { id: parsed.data.productId, isActive: true, category: { isActive: true } },
      select: { id: true },
    });
    if (!product) throw new BadRequestException('Product not found.');
    return this.prisma.wishlistItem.upsert({
      where: { userId_productId: { userId: user.sub, productId: product.id } },
      update: {},
      create: { userId: user.sub, productId: product.id },
    });
  }

  @Delete(':productId')
  async remove(@CurrentUser() user: AuthUser, @Param('productId') productId: string) {
    await this.prisma.wishlistItem.deleteMany({
      where: { userId: user.sub, productId },
    });
    return { removed: true };
  }
}
