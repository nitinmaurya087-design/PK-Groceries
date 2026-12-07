import { Controller, Delete, Get, NotFoundException, Query, UseGuards } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles';
import { evaluateIntegrationReadiness } from './config-readiness';
import { AuthUser, CurrentUser } from './auth/current-user';
import { Prisma, PrismaService } from './prisma.service';
import { StorageService } from './storage.service';
import { categoryInputSchema, productInputSchema, productUpdateSchema } from '@pk-groceries/shared';
import { BadRequestException, ConflictException, Body, Param, Patch, Post } from '@nestjs/common';

const createStaffSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(10).max(20),
    password: z.string().min(12).max(128),
    role: z.enum(['STAFF', 'ADMIN']).default('STAFF'),
  })
  .strict();

const updateStaffSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    role: z.enum(['STAFF', 'ADMIN']).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'At least one field is required.');

const importProductRowSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    sku: z.string().trim().min(2).max(60),
    categorySlug: z.string().trim().min(1).max(120),
    brand: z.string().trim().max(80).optional().nullable(),
    description: z.string().trim().max(1000).optional().nullable(),
    pricePaise: z.number().int().nonnegative(),
    stockQty: z.number().int().nonnegative().default(0),
    unitLabel: z.string().trim().min(1).max(30).default('each'),
    imageUrl: z.string().url().max(500).optional().nullable(),
    isActive: z.boolean().default(true),
    lowStockAt: z.number().int().min(0).max(100000).default(5),
  })
  .strict();

const importProductsSchema = z
  .object({
    rows: z.array(importProductRowSchema).min(1).max(500),
  })
  .strict()
  .refine(
    (d) => new Set(d.rows.map((r) => r.sku.toLowerCase())).size === d.rows.length,
    'Duplicate SKUs found inside the import batch.',
  );

const variantInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    sku: z.string().trim().min(2).max(60),
    barcode: z.string().trim().max(80).optional().nullable(),
    pricePaise: z.number().int().nonnegative(),
    comparePaise: z.number().int().nonnegative().optional().nullable(),
    stockQty: z.number().int().nonnegative().default(0),
    lowStockAt: z.number().int().min(0).max(100000).default(5),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(10000).default(0),
  })
  .strict();

const variantUpdateSchema = variantInputSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Provide at least one field to update.');

const imageUploadSchema = z
  .object({
    mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
    base64Data: z.string().min(8).max(4_000_000),
    altText: z.string().trim().max(200).optional().nullable(),
    isPrimary: z.boolean().default(false),
  })
  .strict();

@Controller('v1/admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}
  @Get('products') products() {
    return this.prisma.product.findMany({
      include: {
        category: { select: { id: true, name: true } },
        variants: { orderBy: { sortOrder: 'asc' } },
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  @Post('products/:id/variants')
  async createVariant(
    @CurrentUser() actor: AuthUser,
    @Param('id') productId: string,
    @Body() body: unknown,
  ) {
    const parsed = variantInputSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found.');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const variant = await tx.productVariant.create({
          data: {
            productId,
            name: parsed.data.name,
            sku: parsed.data.sku,
            pricePaise: parsed.data.pricePaise,
            stockQty: parsed.data.stockQty,
            lowStockAt: parsed.data.lowStockAt,
            isActive: parsed.data.isActive,
            sortOrder: parsed.data.sortOrder,
            ...(parsed.data.barcode !== undefined ? { barcode: parsed.data.barcode } : {}),
            ...(parsed.data.comparePaise !== undefined
              ? { comparePaise: parsed.data.comparePaise }
              : {}),
          },
        });
        if (parsed.data.stockQty > 0) {
          await tx.stockMovement.create({
            data: {
              productId,
              variantId: variant.id,
              quantity: parsed.data.stockQty,
              reason: `VARIANT_CREATED:${actor.sub}`,
            },
          });
        }
        return variant;
      });
    } catch (error) {
      if (isUniqueError(error)) throw new ConflictException('This variant SKU is already in use.');
      throw error;
    }
  }
  @Patch('products/:id/variants/:variantId')
  async updateVariant(
    @Param('id') productId: string,
    @Param('variantId') variantId: string,
    @Body() body: unknown,
  ) {
    const parsed = variantUpdateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const existing = await this.prisma.productVariant.findFirst({
      where: { id: variantId, productId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Variant not found.');
    const update = Object.fromEntries(
      Object.entries(parsed.data).filter(([, value]) => value !== undefined),
    ) as Prisma.ProductVariantUncheckedUpdateInput;
    try {
      return await this.prisma.productVariant.update({ where: { id: variantId }, data: update });
    } catch (error) {
      if (isUniqueError(error)) throw new ConflictException('This variant SKU is already in use.');
      throw error;
    }
  }
  @Delete('products/:id/variants/:variantId')
  async deleteVariant(@Param('id') productId: string, @Param('variantId') variantId: string) {
    const existing = await this.prisma.productVariant.findFirst({
      where: { id: variantId, productId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Variant not found.');
    await this.prisma.productVariant.delete({ where: { id: variantId } });
    return { deleted: true };
  }
  @Post('products/:id/images')
  async uploadProductImage(@Param('id') productId: string, @Body() body: unknown) {
    const parsed = imageUploadSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { images: { select: { id: true } } },
    });
    if (!product) throw new NotFoundException('Product not found.');
    const saved = await this.storage.saveProductImage({
      mimeType: parsed.data.mimeType,
      base64Data: parsed.data.base64Data,
    });
    const makePrimary = parsed.data.isPrimary || product.images.length === 0;
    return this.prisma.$transaction(async (tx) => {
      if (makePrimary) {
        await tx.productImage.updateMany({ where: { productId }, data: { isPrimary: false } });
        await tx.product.update({ where: { id: productId }, data: { imageUrl: saved.url } });
      }
      return tx.productImage.create({
        data: {
          productId,
          url: saved.url,
          storageKey: saved.storageKey,
          isPrimary: makePrimary,
          ...(parsed.data.altText !== undefined ? { altText: parsed.data.altText } : {}),
        },
      });
    });
  }
  @Patch('products/:id/images/:imageId/primary')
  async setPrimaryImage(@Param('id') productId: string, @Param('imageId') imageId: string) {
    const image = await this.prisma.productImage.findFirst({
      where: { id: imageId, productId },
    });
    if (!image) throw new NotFoundException('Image not found.');
    return this.prisma.$transaction(async (tx) => {
      await tx.productImage.updateMany({ where: { productId }, data: { isPrimary: false } });
      const updated = await tx.productImage.update({
        where: { id: imageId },
        data: { isPrimary: true },
      });
      await tx.product.update({ where: { id: productId }, data: { imageUrl: image.url } });
      return updated;
    });
  }
  @Delete('products/:id/images/:imageId')
  async deleteProductImage(@Param('id') productId: string, @Param('imageId') imageId: string) {
    const image = await this.prisma.productImage.findFirst({
      where: { id: imageId, productId },
    });
    if (!image) throw new NotFoundException('Image not found.');
    await this.prisma.productImage.delete({ where: { id: imageId } });
    await this.storage.deleteProductImage(image.storageKey);
    return { deleted: true };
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
    const { description, imageUrl, brand, ...fields } = input;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            ...fields,
            ...(description ? { description } : {}),
            ...(imageUrl ? { imageUrl } : {}),
            ...(brand !== undefined ? { brand } : {}),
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
  @Post('products/import')
  async importProducts(@CurrentUser() actor: AuthUser, @Body() body: unknown) {
    const parsed = importProductsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const skus = parsed.data.rows.map((r) => r.sku);
    const existingProducts = await this.prisma.product.findMany({
      where: { sku: { in: skus } },
      select: { sku: true },
    });
    if (existingProducts.length > 0) {
      throw new ConflictException(
        `Duplicate SKUs already exist: ${existingProducts.map((p) => p.sku).join(', ')}`,
      );
    }
    const categorySlugs = [...new Set(parsed.data.rows.map((r) => r.categorySlug))];
    const categories = await this.prisma.category.findMany({
      where: { slug: { in: categorySlugs }, isActive: true },
      select: { id: true, slug: true },
    });
    const categoryMap = new Map(categories.map((c) => [c.slug, c.id]));
    const missingCategories = categorySlugs.filter((slug) => !categoryMap.has(slug));
    if (missingCategories.length > 0) {
      throw new BadRequestException(
        `Unknown or inactive category slugs: ${missingCategories.join(', ')}`,
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const created: Array<{ id: string; sku: string; name: string }> = [];
      for (const row of parsed.data.rows) {
        const slug = `${row.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')}-${row.sku.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
        const product = await tx.product.create({
          data: {
            categoryId: categoryMap.get(row.categorySlug)!,
            name: row.name,
            sku: row.sku,
            slug,
            pricePaise: row.pricePaise,
            stockQty: row.stockQty,
            unitLabel: row.unitLabel,
            isActive: row.isActive,
            lowStockAt: row.lowStockAt,
            isDemo: false,
            ...(row.brand !== undefined ? { brand: row.brand } : {}),
            ...(row.description !== undefined ? { description: row.description } : {}),
            ...(row.imageUrl !== undefined ? { imageUrl: row.imageUrl } : {}),
          },
          select: { id: true, sku: true, name: true },
        });
        if (row.stockQty > 0) {
          await tx.stockMovement.create({
            data: {
              productId: product.id,
              quantity: row.stockQty,
              reason: `PRODUCT_IMPORT:${actor.sub}`,
            },
          });
        }
        created.push(product);
      }
      await tx.auditLog.create({
        data: {
          actorId: actor.sub,
          action: 'PRODUCTS_IMPORTED',
          entityType: 'Product',
          details: { count: created.length },
        },
      });
      return { importedCount: created.length, products: created };
    });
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
  @Get('dashboard') async dashboard(@Query('days') daysParam?: string) {
    const days = Math.min(365, Math.max(1, Number(daysParam) || 1));
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const start = new Date(todayStart);
    if (days > 1) {
      start.setDate(start.getDate() - (days - 1));
    }
    const [
      ordersInPeriod,
      todaysOrders,
      totalOrders,
      pendingOrders,
      completedOrders,
      cancelledOrders,
      refundStats,
      activeProducts,
      totalProducts,
      customers,
      stockItems,
      sales,
      recentOrders,
      topItems,
      channelGroups,
    ] = await Promise.all([
      this.prisma.order.count({ where: { createdAt: { gte: start } } }),
      this.prisma.order.count({ where: { createdAt: { gte: todayStart } } }),
      this.prisma.order.count(),
      this.prisma.order.count({
        where: {
          createdAt: { gte: start },
          status: {
            in: ['PENDING', 'CONFIRMED', 'PACKING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'],
          },
        },
      }),
      this.prisma.order.count({ where: { createdAt: { gte: start }, status: 'DELIVERED' } }),
      this.prisma.order.count({ where: { createdAt: { gte: start }, status: 'CANCELLED' } }),
      this.prisma.orderRefund.aggregate({
        where: { createdAt: { gte: start } },
        _sum: { amountPaise: true },
        _count: { id: true },
      }),
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.product.count(),
      this.prisma.user.count({ where: { role: 'CUSTOMER', isActive: true } }),
      this.prisma.product.findMany({
        where: { isActive: true, isDemo: false },
        select: { stockQty: true, lowStockAt: true },
      }),
      this.prisma.order.aggregate({
        where: { createdAt: { gte: start }, paymentStatus: 'PAID' },
        _sum: { totalPaise: true },
        _count: { id: true },
      }),
      this.prisma.order.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          channel: true,
          totalPaise: true,
          createdAt: true,
        },
      }),
      this.prisma.orderItem.groupBy({
        by: ['productId', 'productName'],
        where: { order: { createdAt: { gte: start }, status: { not: 'CANCELLED' } } },
        _sum: { quantity: true, lineTotalPaise: true },
        orderBy: { _sum: { quantity: 'desc' } },
        take: 5,
      }),
      this.prisma.order.groupBy({
        by: ['channel'],
        where: { createdAt: { gte: start }, paymentStatus: 'PAID' },
        _count: { id: true },
        _sum: { totalPaise: true },
      }),
    ]);
    const outOfStockProducts = stockItems.filter((item) => item.stockQty <= 0).length;
    const lowStock = stockItems.filter(
      (item) => item.stockQty > 0 && item.stockQty <= item.lowStockAt,
    ).length;
    const paidCount = sales._count.id;
    const paidTotalPaise = sales._sum.totalPaise ?? 0;
    return {
      ordersToday: ordersInPeriod,
      todaysOrders,
      totalOrders,
      pendingOrders,
      completedOrders,
      cancelledOrders,
      refundedOrders: refundStats._count.id,
      refundedTotalPaise: refundStats._sum.amountPaise ?? 0,
      activeProducts,
      totalProducts,
      customers,
      lowStockProducts: lowStock,
      outOfStockProducts,
      verifiedPaidSalesTodayPaise: paidTotalPaise,
      averageOrderValuePaise: paidCount > 0 ? Math.round(paidTotalPaise / paidCount) : 0,
      recentOrders,
      bestSellingProducts: topItems.map((t) => ({
        productId: t.productId,
        productName: t.productName,
        quantitySold: t._sum.quantity ?? 0,
        revenuePaise: t._sum.lineTotalPaise ?? 0,
      })),
      onlineVsPos: Object.fromEntries(
        channelGroups.map((g) => [
          g.channel,
          { orders: g._count.id, salesPaise: g._sum.totalPaise ?? 0 },
        ]),
      ),
    };
  }

  @Get('audit-logs')
  auditLogs() {
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  @Get('config-readiness')
  async configReadiness() {
    const [realInStockProducts, settings] = await Promise.all([
      this.prisma.product.count({
        where: { isActive: true, isDemo: false, stockQty: { gt: 0 } },
      }),
      this.prisma.storeSettings.findUnique({ where: { id: 1 } }),
    ]);
    return evaluateIntegrationReadiness({
      realInStockProducts,
      deliveryEnabled: settings?.deliveryEnabled ?? false,
      serviceablePincodesCount: settings?.serviceablePincodes.length ?? 0,
    });
  }

  @Get('staff')
  @Roles('ADMIN')
  listStaff() {
    return this.prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'STAFF'] } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  @Post('staff')
  @Roles('ADMIN')
  async createStaff(@CurrentUser() actor: AuthUser, @Body() body: unknown) {
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const passwordHash = await hash(parsed.data.password, 12);
    try {
      const staff = await this.prisma.user.create({
        data: {
          name: parsed.data.name,
          email: parsed.data.email.toLowerCase(),
          phone: parsed.data.phone,
          passwordHash,
          role: parsed.data.role,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      });
      await this.prisma.auditLog.create({
        data: {
          actorId: actor.sub,
          action: 'STAFF_CREATED',
          entityType: 'User',
          entityId: staff.id,
          details: { role: staff.role, email: staff.email },
        },
      });
      return staff;
    } catch (error) {
      if (isUniqueError(error)) {
        throw new ConflictException('Email or phone is already registered.');
      }
      throw error;
    }
  }

  @Patch('staff/:id')
  @Roles('ADMIN')
  async updateStaff(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = updateStaffSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const existing = await this.prisma.user.findFirst({
      where: { id, role: { in: ['ADMIN', 'STAFF'] } },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Staff account not found.');
    if (id === actor.sub && parsed.data.isActive === false) {
      throw new BadRequestException('You cannot deactivate your own account.');
    }
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorId: actor.sub,
        action: 'STAFF_UPDATED',
        entityType: 'User',
        entityId: id,
        details: parsed.data,
      },
    });
    return updated;
  }
}

function isUniqueError(error: unknown): error is { code: 'P2002' } {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
