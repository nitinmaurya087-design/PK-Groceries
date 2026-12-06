import { BadRequestException, Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { z } from 'zod';
type HeaderSetter = { setHeader(name: string, value: string): void };
import { AuthGuard } from './auth/auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles';
import { PrismaService } from './prisma.service';

const rangeSchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  format: z.enum(['json', 'csv']).optional(),
});

function toCsv(headers: string[], rows: Array<Array<string | number | null>>) {
  const escape = (v: string | number | null) => {
    const s = v === null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}

@Controller('v1/admin/reports')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('sales')
  async sales(
    @Query() query: Record<string, string | undefined>,
    @Res({ passthrough: true }) res: HeaderSetter,
  ) {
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
    const channels = {
      ONLINE: { orders: 0, salesPaise: 0 },
      POS: { orders: 0, salesPaise: 0 },
      ...Object.fromEntries(
        rows.map((row) => [
          row.channel,
          { orders: row._count.id, salesPaise: row._sum.totalPaise ?? 0 },
        ]),
      ),
    };
    if (parsed.data.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="sales-report.csv"');
      return toCsv(
        ['Channel', 'Orders', 'Sales (Paise)'],
        Object.entries(channels).map(([channel, data]) => [channel, data.orders, data.salesPaise]),
      );
    }
    return { from, to, channels };
  }

  @Get('products')
  async products(@Query('format') format?: string, @Res({ passthrough: true }) res?: HeaderSetter) {
    const items = await this.prisma.orderItem.groupBy({
      by: ['productId', 'productName', 'sku'],
      _sum: { quantity: true, lineTotalPaise: true },
      orderBy: { _sum: { lineTotalPaise: 'desc' } },
      take: 100,
    });
    const rows = items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      sku: i.sku,
      quantitySold: i._sum.quantity ?? 0,
      revenuePaise: i._sum.lineTotalPaise ?? 0,
    }));
    if (format === 'csv' && res) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="product-report.csv"');
      return toCsv(
        ['Product ID', 'Name', 'SKU', 'Quantity Sold', 'Revenue (Paise)'],
        rows.map((r) => [r.productId, r.productName, r.sku, r.quantitySold, r.revenuePaise]),
      );
    }
    return rows;
  }

  @Get('refunds')
  async refunds(@Query('format') format?: string, @Res({ passthrough: true }) res?: HeaderSetter) {
    const rows = await this.prisma.orderRefund.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { order: { select: { orderNumber: true, channel: true } } },
    });
    if (format === 'csv' && res) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="refunds-report.csv"');
      return toCsv(
        ['Refund ID', 'Order Number', 'Channel', 'Amount (Paise)', 'Method', 'Reason', 'Created'],
        rows.map((r) => [
          r.id,
          r.order.orderNumber,
          r.order.channel,
          r.amountPaise,
          r.method,
          r.reason,
          r.createdAt.toISOString(),
        ]),
      );
    }
    return rows;
  }

  @Get('pos')
  async posShifts() {
    return this.prisma.posShift.findMany({
      orderBy: { openedAt: 'desc' },
      take: 50,
      include: { staff: { select: { id: true, name: true, email: true } } },
    });
  }
}
