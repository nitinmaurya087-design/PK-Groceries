import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from './auth/auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles';
import { AuthUser, CurrentUser } from './auth/current-user';
import { Prisma, PrismaService } from './prisma.service';
import { categoryInputSchema, productInputSchema, productUpdateSchema } from '@pk-groceries/shared';
import { BadRequestException, ConflictException, Body, Param, Patch, Post } from '@nestjs/common';

@Controller('v1/admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('products') products() {
    return this.prisma.product.findMany({
      include: { category: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }
  @Post('products') async createProduct(@CurrentUser() actor: AuthUser, @Body() body: unknown) {
    const parsed = productInputSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const input = parsed.data;
    const category = await this.prisma.category.findFirst({
      where: { id: input.categoryId, isActive: true },
    });
    if (!category) throw new BadRequestException('Choose an active category.');
    const slug = `${input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${input.sku.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const { description, imageUrl, ...fields } = input;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            ...fields,
            ...(description ? { description } : {}),
            ...(imageUrl ? { imageUrl } : {}),
            slug,
            isDemo: false,
          },
        });
        if (input.stockQty > 0)
          await tx.stockMovement.create({
            data: {
              productId: product.id,
              quantity: input.stockQty,
              reason: `PRODUCT_CREATED:${actor.sub}`,
            },
          });
        return product;
      });
    } catch (error) {
      if (isUniqueError(error)) throw new ConflictException('This SKU is already in use.');
      throw error;
    }
  }
  @Patch('products/:id') async updateProduct(@Param('id') id: string, @Body() body: unknown) {
    const parsed = productUpdateSchema.safeParse(body);
    if (!parsed.success || !Object.keys(parsed.data ?? {}).length)
      throw new BadRequestException(
        parsed.success ? 'Provide at least one field to update.' : parsed.error.flatten(),
      );
    if (
      parsed.data.categoryId &&
      !(await this.prisma.category.findFirst({
        where: { id: parsed.data.categoryId, isActive: true },
        select: { id: true },
      }))
    )
      throw new BadRequestException('Choose an existing category.');
    const update = Object.fromEntries(
      Object.entries(parsed.data).filter(([, value]) => value !== undefined),
    ) as Prisma.ProductUncheckedUpdateInput;
    try {
      return await this.prisma.product.update({ where: { id }, data: update });
    } catch (error) {
      if (isUniqueError(error)) throw new ConflictException('This SKU is already in use.');
      throw error;
    }
  }
  @Get('categories') categories() {
    return this.prisma.category.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { sortOrder: 'asc' },
    });
  }
  @Post('categories') async createCategory(@Body() body: unknown) {
    const parsed = categoryInputSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const { description, parentId, imageUrl, ...fields } = parsed.data;
    try {
      return await this.prisma.category.create({
        data: {
          ...fields,
          ...(description ? { description } : {}),
          ...(imageUrl ? { imageUrl } : {}),
          ...(parentId ? { parent: { connect: { id: parentId } } } : {}),
        },
      });
    } catch (error) {
      if (isUniqueError(error))
        throw new ConflictException('This category slug is already in use.');
      throw error;
    }
  }
  @Patch('categories/:id') async updateCategory(@Param('id') id: string, @Body() body: unknown) {
    const parsed = categoryInputSchema.partial().safeParse(body);
    if (!parsed.success || !Object.keys(parsed.data ?? {}).length)
      throw new BadRequestException(
        parsed.success ? 'Provide at least one field to update.' : parsed.error.flatten(),
      );
    const update = Object.fromEntries(
      Object.entries(parsed.data).filter(([, value]) => value !== undefined),
    ) as Prisma.CategoryUncheckedUpdateInput;
    if (
      parsed.data.parentId &&
      (parsed.data.parentId === id ||
        !(await this.prisma.category.findUnique({
          where: { id: parsed.data.parentId },
          select: { id: true },
        })))
    )
      throw new BadRequestException('Choose an existing parent category other than this category.');
    try {
      return await this.prisma.category.update({ where: { id }, data: update });
    } catch (error) {
      if (isUniqueError(error))
        throw new ConflictException('This category slug is already in use.');
      throw error;
    }
  }
  @Get('dashboard') async dashboard() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [orders, products, customers, stockItems, sales] = await Promise.all([
      this.prisma.order.count({ where: { createdAt: { gte: start } } }),
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.user.count({ where: { role: 'CUSTOMER', isActive: true } }),
      this.prisma.product.findMany({
        where: { isActive: true, isDemo: false },
        select: { stockQty: true, lowStockAt: true },
      }),
      this.prisma.order.aggregate({
        where: { createdAt: { gte: start }, paymentStatus: 'PAID' },
        _sum: { totalPaise: true },
      }),
    ]);
    const lowStock = stockItems.filter((item) => item.stockQty <= item.lowStockAt).length;
    return {
      ordersToday: orders,
      activeProducts: products,
      customers,
      lowStockProducts: lowStock,
      verifiedPaidSalesTodayPaise: sales._sum.totalPaise ?? 0,
    };
  }
}

function isUniqueError(error: unknown): error is { code: 'P2002' } {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
