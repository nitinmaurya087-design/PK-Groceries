import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { productQuerySchema } from '@pk-groceries/shared';
import { PrismaService } from './prisma.service';

@Controller('v1')
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}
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
  @Get('products/:slug') product(@Param('slug') slug: string) {
    return this.prisma.product.findFirst({
      where: { slug, isActive: true, category: { isActive: true } },
      include: { category: { select: { id: true, name: true, slug: true } } },
    });
  }
  @Get('products') async products(
    @Query() query: Record<string, string | undefined>,
  ): Promise<unknown> {
    const parsed = productQuerySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const { q, categoryId, page, pageSize } = parsed.data;
    const where = {
      isActive: true,
      category: { isActive: true },
      ...(categoryId ? { categoryId } : {}),
      ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: { category: { select: { id: true, name: true, slug: true } } },
        orderBy: { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, page, pageSize, total };
  }
}
