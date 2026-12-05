import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles';
import { PrismaService } from './prisma.service';
const rangeSchema = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() });
@Controller('v1/admin/reports')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('sales') async sales(@Query() query: Record<string, string | undefined>) {
    const parsed = rangeSchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const from = parsed.data.from ?? new Date(new Date().setHours(0, 0, 0, 0));
    const to = parsed.data.to ?? new Date();
    if (from > to) throw new BadRequestException('The start date must be before the end date.');
    const rows = await this.prisma.order.groupBy({
      by: ['channel'],
      where: { paymentStatus: 'PAID', createdAt: { gte: from, lte: to } },
      _count: { id: true },
      _sum: { totalPaise: true },
    });
    return {
      from,
      to,
      channels: {
        ONLINE: { orders: 0, salesPaise: 0 },
        POS: { orders: 0, salesPaise: 0 },
        ...Object.fromEntries(
          rows.map((row) => [
            row.channel,
            { orders: row._count.id, salesPaise: row._sum.totalPaise ?? 0 },
          ]),
        ),
      },
    };
  }
}
