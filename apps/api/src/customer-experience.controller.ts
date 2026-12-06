import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  productReviewSchema,
  shoppingListItemSchema,
  shoppingListSchema,
} from '@pk-groceries/shared';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { Roles } from './auth/roles';
import { RolesGuard } from './auth/roles.guard';
import { PrismaService } from './prisma.service';

const reviewModerationSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  adminNote: z.string().trim().max(300).nullable().optional(),
});

const notificationPrefsSchema = z.object({
  notifyOrderUpdates: z.boolean().optional(),
  marketingOptIn: z.boolean().optional(),
});

const substitutionResponseSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
});

@Controller('v1')
export class CustomerExperienceController {
  constructor(private readonly prisma: PrismaService) {}

  // --- Recently Viewed Products ---
  @Get('products/recently-viewed')
  @UseGuards(AuthGuard)
  async getRecentlyViewed(@CurrentUser() user: AuthUser) {
    const rows = await this.prisma.recentlyViewedProduct.findMany({
      where: {
        userId: user.sub,
        product: { isActive: true, category: { isActive: true } },
      },
      orderBy: { viewedAt: 'desc' },
      take: 12,
      include: {
        product: {
          include: {
            category: { select: { id: true, name: true, slug: true } },
            variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
            images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
          },
        },
      },
    });
    return rows.map((r) => ({ ...r.product, viewedAt: r.viewedAt }));
  }

  @Post('products/:id/view')
  @UseGuards(AuthGuard)
  async recordView(@CurrentUser() user: AuthUser, @Param('id') productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found.');
    await this.prisma.recentlyViewedProduct.upsert({
      where: { userId_productId: { userId: user.sub, productId } },
      update: { viewedAt: new Date() },
      create: { userId: user.sub, productId },
    });
    return { ok: true };
  }

  // --- Saved Shopping Lists ---
  @Get('shopping-lists')
  @UseGuards(AuthGuard)
  listShoppingLists(@CurrentUser() user: AuthUser) {
    return this.prisma.shoppingList.findMany({
      where: { userId: user.sub },
      orderBy: { updatedAt: 'desc' },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                pricePaise: true,
                stockQty: true,
                unitLabel: true,
                imageUrl: true,
                isActive: true,
                isDemo: true,
                variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
              },
            },
          },
        },
      },
    });
  }

  @Post('shopping-lists')
  @UseGuards(AuthGuard)
  async createShoppingList(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = shoppingListSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.prisma.shoppingList.create({
      data: { userId: user.sub, name: parsed.data.name },
      include: { items: true },
    });
  }

  @Patch('shopping-lists/:id')
  @UseGuards(AuthGuard)
  async renameShoppingList(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = shoppingListSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const updated = await this.prisma.shoppingList.updateMany({
      where: { id, userId: user.sub },
      data: { name: parsed.data.name },
    });
    if (!updated.count) throw new NotFoundException('Shopping list not found.');
    return { ok: true, name: parsed.data.name };
  }

  @Delete('shopping-lists/:id')
  @UseGuards(AuthGuard)
  async deleteShoppingList(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const deleted = await this.prisma.shoppingList.deleteMany({
      where: { id, userId: user.sub },
    });
    if (!deleted.count) throw new NotFoundException('Shopping list not found.');
    return { ok: true };
  }

  @Post('shopping-lists/:id/items')
  @UseGuards(AuthGuard)
  async addShoppingListItem(
    @CurrentUser() user: AuthUser,
    @Param('id') listId: string,
    @Body() body: unknown,
  ) {
    const parsed = shoppingListItemSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const list = await this.prisma.shoppingList.findFirst({
      where: { id: listId, userId: user.sub },
    });
    if (!list) throw new NotFoundException('Shopping list not found.');
    const variantId = parsed.data.variantId ?? null;
    const existing = await this.prisma.shoppingListItem.findFirst({
      where: { listId, productId: parsed.data.productId, variantId },
    });
    if (existing) {
      return this.prisma.shoppingListItem.update({
        where: { id: existing.id },
        data: { quantity: Math.min(100, existing.quantity + parsed.data.quantity) },
      });
    }
    return this.prisma.shoppingListItem.create({
      data: {
        listId,
        productId: parsed.data.productId,
        variantId,
        quantity: parsed.data.quantity,
      },
    });
  }

  @Patch('shopping-lists/:id/items/:itemId')
  @UseGuards(AuthGuard)
  async updateShoppingListItem(
    @CurrentUser() user: AuthUser,
    @Param('id') listId: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    const qty =
      body && typeof body === 'object' && 'quantity' in body ? Number(body.quantity) : NaN;
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      throw new BadRequestException('Quantity must be between 1 and 100.');
    }
    const list = await this.prisma.shoppingList.findFirst({
      where: { id: listId, userId: user.sub },
    });
    if (!list) throw new NotFoundException('Shopping list not found.');
    const updated = await this.prisma.shoppingListItem.updateMany({
      where: { id: itemId, listId },
      data: { quantity: qty },
    });
    if (!updated.count) throw new NotFoundException('List item not found.');
    return { ok: true, quantity: qty };
  }

  @Delete('shopping-lists/:id/items/:itemId')
  @UseGuards(AuthGuard)
  async removeShoppingListItem(
    @CurrentUser() user: AuthUser,
    @Param('id') listId: string,
    @Param('itemId') itemId: string,
  ) {
    const list = await this.prisma.shoppingList.findFirst({
      where: { id: listId, userId: user.sub },
    });
    if (!list) throw new NotFoundException('Shopping list not found.');
    await this.prisma.shoppingListItem.deleteMany({ where: { id: itemId, listId } });
    return { ok: true };
  }

  @Post('shopping-lists/:id/add-to-cart')
  @UseGuards(AuthGuard)
  async addShoppingListToCart(@CurrentUser() user: AuthUser, @Param('id') listId: string) {
    const list = await this.prisma.shoppingList.findFirst({
      where: { id: listId, userId: user.sub },
      include: {
        items: {
          include: {
            product: { include: { variants: true } },
          },
        },
      },
    });
    if (!list) throw new NotFoundException('Shopping list not found.');
    const cart = await this.prisma.cart.upsert({
      where: { userId: user.sub },
      update: {},
      create: { userId: user.sub },
    });

    const addedItems: Array<{ productId: string; name: string; quantity: number }> = [];
    const unavailableItems: Array<{ productId: string; name: string; reason: string }> = [];

    for (const item of list.items) {
      const p = item.product;
      const variant = item.variantId
        ? p.variants.find((v) => v.id === item.variantId && v.isActive)
        : null;
      const availableStock = variant ? variant.stockQty : p.stockQty;
      if (!p.isActive || p.isDemo || (item.variantId && !variant) || availableStock < 1) {
        unavailableItems.push({
          productId: p.id,
          name: p.name,
          reason: availableStock < 1 ? 'Out of stock' : 'Unavailable',
        });
        continue;
      }
      const addQty = Math.min(item.quantity, availableStock);
      const existing = await this.prisma.cartItem.findFirst({
        where: { cartId: cart.id, productId: p.id, variantId: item.variantId ?? null },
      });
      if (existing) {
        await this.prisma.cartItem.update({
          where: { id: existing.id },
          data: { quantity: Math.min(availableStock, existing.quantity + addQty) },
        });
      } else {
        await this.prisma.cartItem.create({
          data: {
            cartId: cart.id,
            productId: p.id,
            variantId: item.variantId ?? null,
            quantity: addQty,
          },
        });
      }
      addedItems.push({ productId: p.id, name: p.name, quantity: addQty });
    }
    return { addedCount: addedItems.length, addedItems, unavailableItems };
  }

  // --- Reorder & Buy Again ---
  @Get('orders/buy-again')
  @UseGuards(AuthGuard)
  async buyAgain(@CurrentUser() user: AuthUser) {
    const items = await this.prisma.orderItem.findMany({
      where: {
        order: { userId: user.sub, status: { not: 'CANCELLED' } },
        product: { isActive: true, isDemo: false },
      },
      orderBy: { order: { createdAt: 'desc' } },
      take: 40,
      include: {
        product: {
          include: {
            category: { select: { id: true, name: true, slug: true } },
            variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
            images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
          },
        },
      },
    });
    const seen = new Set<string>();
    const unique: Array<(typeof items)[number]['product']> = [];
    for (const item of items) {
      if (!seen.has(item.productId)) {
        seen.add(item.productId);
        unique.push(item.product);
      }
    }
    return unique.slice(0, 12);
  }

  @Post('orders/:id/reorder-preview')
  @UseGuards(AuthGuard)
  async reorderPreview(@CurrentUser() user: AuthUser, @Param('id') orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId: user.sub },
      include: {
        items: {
          include: {
            product: { include: { variants: true } },
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Order not found.');
    return order.items.map((item) => {
      const variant = item.variantId
        ? item.product.variants.find((v) => v.id === item.variantId && v.isActive)
        : null;
      const currentPricePaise = variant ? variant.pricePaise : item.product.pricePaise;
      const availableStock = variant ? variant.stockQty : item.product.stockQty;
      const available =
        item.product.isActive &&
        !item.product.isDemo &&
        (!item.variantId || Boolean(variant)) &&
        availableStock > 0;
      return {
        orderItemId: item.id,
        productId: item.productId,
        variantId: item.variantId,
        productName: item.product.name,
        variantName: variant?.name ?? item.variantName,
        requestedQuantity: item.quantity,
        addableQuantity: available ? Math.min(item.quantity, availableStock) : 0,
        previousPricePaise: item.unitPricePaise,
        currentPricePaise,
        priceChanged: currentPricePaise !== item.unitPricePaise,
        availableStock,
        available,
      };
    });
  }

  // --- Verified-Purchase Product Reviews ---
  @Get('products/:id/reviews')
  async productReviews(@Param('id') productId: string) {
    const [reviews, agg] = await Promise.all([
      this.prisma.productReview.findMany({
        where: { productId, status: 'APPROVED' },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          user: { select: { name: true } },
        },
      }),
      this.prisma.productReview.aggregate({
        where: { productId, status: 'APPROVED' },
        _avg: { rating: true },
        _count: { id: true },
      }),
    ]);
    return {
      averageRating: agg._avg.rating ? Number(agg._avg.rating.toFixed(1)) : null,
      reviewCount: agg._count.id,
      reviews,
    };
  }

  @Post('reviews')
  @UseGuards(AuthGuard)
  async submitReview(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = productReviewSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const deliveredItem = await this.prisma.orderItem.findFirst({
      where: {
        productId: parsed.data.productId,
        order: { userId: user.sub, status: 'DELIVERED' },
      },
      orderBy: { order: { createdAt: 'desc' } },
      select: { orderId: true },
    });
    if (!deliveredItem) {
      throw new ConflictException(
        'Only customers with a delivered order containing this product can leave a verified review.',
      );
    }
    const duplicate = await this.prisma.productReview.findUnique({
      where: { userId_productId: { userId: user.sub, productId: parsed.data.productId } },
    });
    if (duplicate) {
      throw new ConflictException('You have already submitted a review for this product.');
    }
    return this.prisma.productReview.create({
      data: {
        userId: user.sub,
        productId: parsed.data.productId,
        orderId: deliveredItem.orderId,
        rating: parsed.data.rating,
        comment: parsed.data.comment ?? null,
        status: 'PENDING',
      },
    });
  }

  @Get('admin/reviews')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  listAdminReviews(@Query('status') status?: string) {
    const validStatus =
      status === 'PENDING' || status === 'APPROVED' || status === 'REJECTED' ? status : undefined;
    return this.prisma.productReview.findMany({
      ...(validStatus ? { where: { status: validStatus } } : {}),
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { name: true, email: true } },
        product: { select: { name: true, slug: true } },
      },
    });
  }

  @Patch('admin/reviews/:id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  async moderateReview(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = reviewModerationSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const review = await this.prisma.productReview.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Review not found.');
    const updated = await this.prisma.productReview.update({
      where: { id },
      data: { status: parsed.data.status, adminNote: parsed.data.adminNote ?? null },
    });
    await this.prisma.auditLog.create({
      data: {
        actorId: actor.sub,
        action: `REVIEW_${parsed.data.status}`,
        entityType: 'ProductReview',
        entityId: id,
      },
    });
    return updated;
  }

  // --- Customer Loyalty Wallet ---
  @Get('loyalty/wallet')
  @UseGuards(AuthGuard)
  async loyaltyWallet(@CurrentUser() user: AuthUser) {
    const transactions = await this.prisma.loyaltyTransaction.findMany({
      where: { userId: user.sub },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const balancePoints = transactions.reduce((sum, t) => sum + t.points, 0);
    const totalEarned = transactions
      .filter((t) => t.points > 0)
      .reduce((sum, t) => sum + t.points, 0);
    const totalRedeemed = Math.abs(
      transactions.filter((t) => t.points < 0).reduce((sum, t) => sum + t.points, 0),
    );
    return {
      balancePoints,
      totalEarned,
      totalRedeemed,
      rulesConfigured: false,
      redemptionNote: 'Loyalty earning and redemption rates await owner configuration.',
      transactions,
    };
  }

  // --- Notification Preferences ---
  @Get('notifications/preferences')
  @UseGuards(AuthGuard)
  async getNotificationPrefs(@CurrentUser() user: AuthUser) {
    const u = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: { notifyOrderUpdates: true, marketingOptIn: true },
    });
    if (!u) throw new NotFoundException('User not found.');
    return u;
  }

  @Patch('notifications/preferences')
  @UseGuards(AuthGuard)
  async updateNotificationPrefs(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = notificationPrefsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.prisma.user.update({
      where: { id: user.sub },
      data: {
        ...(parsed.data.notifyOrderUpdates !== undefined
          ? { notifyOrderUpdates: parsed.data.notifyOrderUpdates }
          : {}),
        ...(parsed.data.marketingOptIn !== undefined
          ? { marketingOptIn: parsed.data.marketingOptIn }
          : {}),
      },
      select: { notifyOrderUpdates: true, marketingOptIn: true },
    });
  }

  // --- Order Substitution Customer Response ---
  @Post('orders/:id/substitutions/:subId/respond')
  @UseGuards(AuthGuard)
  async respondSubstitution(
    @CurrentUser() user: AuthUser,
    @Param('id') orderId: string,
    @Param('subId') subId: string,
    @Body() body: unknown,
  ) {
    const parsed = substitutionResponseSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, userId: user.sub } });
      if (!order) throw new NotFoundException('Order not found.');
      const sub = await tx.orderSubstitution.findFirst({ where: { id: subId, orderId } });
      if (!sub) throw new NotFoundException('Substitution proposal not found.');
      if (sub.status !== 'PENDING') {
        throw new ConflictException('Substitution has already been responded to.');
      }
      const updated = await tx.orderSubstitution.update({
        where: { id: sub.id },
        data: { status: parsed.data.decision, respondedAt: new Date() },
      });
      if (parsed.data.decision === 'APPROVED') {
        const nextTotal = Math.max(0, order.totalPaise + sub.priceDeltaPaise);
        await tx.order.update({
          where: { id: order.id },
          data: {
            subtotalPaise: Math.max(0, order.subtotalPaise + sub.priceDeltaPaise),
            totalPaise: nextTotal,
          },
        });
      }
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          actorId: user.sub,
          status: order.status,
          note: `Customer ${parsed.data.decision.toLowerCase()} substitution (${sub.substituteName})`,
        },
      });
      return updated;
    });
  }
}
