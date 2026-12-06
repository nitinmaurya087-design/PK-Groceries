import { BadRequestException, Controller, Get, Param, Query, Res } from '@nestjs/common';
import { productQuerySchema } from '@pk-groceries/shared';
import { PrismaService } from './prisma.service';
import { StorageService } from './storage.service';

@Controller('v1')
export class CatalogController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  @Get('uploads/products/:fileName')
  async serveProductImage(
    @Param('fileName') fileName: string,
    @Res() res: { setHeader(k: string, v: string): void; send(b: Buffer): void },
  ) {
    const { buffer, mimeType } = await this.storage.readProductImage(fileName);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buffer);
  }
  @Get('categories') categories() {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        imageUrl: true,
        isDemo: true,
        parentId: true,
      },
    });
  }
  @Get('products/suggestions')
  async suggestions(@Query('q') q?: string) {
    const query = q?.trim() ?? '';
    if (query.length < 1) return [];
    return this.prisma.product.findMany({
      where: {
        isActive: true,
        category: { isActive: true },
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { brand: { contains: query, mode: 'insensitive' } },
          { sku: { contains: query, mode: 'insensitive' } },
        ],
      },
      orderBy: [{ isDemo: 'asc' }, { name: 'asc' }],
      take: 8,
      select: { id: true, name: true, slug: true, pricePaise: true, unitLabel: true },
    });
  }
  @Get('products/:slug') async product(@Param('slug') slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, isActive: true, category: { isActive: true } },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
      },
    });
    if (!product) return null;
    const agg = await this.prisma.productReview.aggregate({
      where: { productId: product.id, status: 'APPROVED' },
      _avg: { rating: true },
      _count: { id: true },
    });
    return {
      ...product,
      reviewStats: {
        averageRating: agg._avg.rating ? Number(agg._avg.rating.toFixed(1)) : null,
        reviewCount: agg._count.id,
      },
    };
  }
  @Get('products') async products(
    @Query() query: Record<string, string | undefined>,
  ): Promise<unknown> {
    const parsed = productQuerySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const { q, categoryId, brand, inStock, minPricePaise, maxPricePaise, sort, page, pageSize } =
      parsed.data;
    const where = {
      isActive: true,
      category: { isActive: true },
      ...(categoryId ? { categoryId } : {}),
      ...(brand ? { brand: { equals: brand, mode: 'insensitive' as const } } : {}),
      ...(inStock === 'true' ? { stockQty: { gt: 0 } } : {}),
      ...(minPricePaise !== undefined || maxPricePaise !== undefined
        ? {
            pricePaise: {
              ...(minPricePaise !== undefined ? { gte: minPricePaise } : {}),
              ...(maxPricePaise !== undefined ? { lte: maxPricePaise } : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { brand: { contains: q, mode: 'insensitive' as const } },
              { sku: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const orderBy =
      sort === 'price_asc'
        ? { pricePaise: 'asc' as const }
        : sort === 'price_desc'
          ? { pricePaise: 'desc' as const }
          : sort === 'newest'
            ? { createdAt: 'desc' as const }
            : sort === 'popular'
              ? [{ orderItems: { _count: 'desc' as const } }, { name: 'asc' as const }]
              : sort === 'featured'
                ? [{ isFeatured: 'desc' as const }, { name: 'asc' as const }]
                : { name: 'asc' as const };
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        },
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, page, pageSize, total };
  }
}
