import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { Roles } from './auth/roles';
import { RolesGuard } from './auth/roles.guard';
import { PrismaService } from './prisma.service';

const loyaltyAdjustmentSchema = z
  .object({
    points: z
      .number()
      .int()
      .min(-100000)
      .max(100000)
      .refine((v) => v !== 0, 'Points must be non-zero.'),
    reason: z.string().trim().min(3).max(200),
    orderId: z.string().min(1).optional().nullable(),
  })
  .strict();

const updateTicketSchema = z
  .object({
    status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
    staffNotes: z.string().trim().max(1000).optional().nullable(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'At least one field is required.');

const createTicketSchema = z
  .object({
    subject: z.string().trim().min(3).max(160),
    message: z.string().trim().min(5).max(2000),
    orderId: z.string().min(1).optional().nullable(),
  })
  .strict();

function computeSegment(orderCount: number, totalSpentPaise: number, lastOrderAt: Date | null) {
  if (orderCount === 0) return 'NEW';
  if (totalSpentPaise >= 500000 || orderCount >= 10) return 'VIP';
  if (lastOrderAt && Date.now() - lastOrderAt.getTime() > 60 * 24 * 60 * 60 * 1000) {
    return 'AT_RISK';
  }
  return 'ACTIVE';
}

@Controller('v1/admin/crm')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class AdminCrmController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('customers')
  async customers() {
    const users = await this.prisma.user.findMany({
      where: { role: 'CUSTOMER' },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        orders: {
          where: { status: { not: 'CANCELLED' } },
          select: { totalPaise: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
        loyaltyTransactions: { select: { points: true } },
        _count: { select: { supportTickets: true } },
      },
    });

    return users.map((u) => {
      const orderCount = u.orders.length;
      const totalSpentPaise = u.orders.reduce((sum, o) => sum + o.totalPaise, 0);
      const lastOrderAt = u.orders[0]?.createdAt ?? null;
      const loyaltyPoints = u.loyaltyTransactions.reduce((sum, t) => sum + t.points, 0);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        isActive: u.isActive,
        createdAt: u.createdAt,
        orderCount,
        totalSpentPaise,
        lastOrderAt,
        loyaltyPoints,
        ticketCount: u._count.supportTickets,
        segment: computeSegment(orderCount, totalSpentPaise, lastOrderAt),
      };
    });
  }

  @Get('customers/:id')
  async customerDetail(@Param('id') id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, role: 'CUSTOMER' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        addresses: true,
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            paymentMethod: true,
            paymentStatus: true,
            totalPaise: true,
            createdAt: true,
          },
        },
        loyaltyTransactions: { orderBy: { createdAt: 'desc' }, take: 50 },
        supportTickets: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });
    if (!user) throw new NotFoundException('Customer not found.');
    const loyaltyPoints = user.loyaltyTransactions.reduce((sum, t) => sum + t.points, 0);
    return { ...user, loyaltyPoints };
  }

  @Post('customers/:id/loyalty')
  async adjustLoyalty(
    @CurrentUser() actor: AuthUser,
    @Param('id') userId: string,
    @Body() body: unknown,
  ) {
    const parsed = loyaltyAdjustmentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const user = await this.prisma.user.findFirst({
      where: { id: userId, role: 'CUSTOMER' },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('Customer not found.');
    if (parsed.data.points < 0) {
      const balance = await this.prisma.loyaltyTransaction.aggregate({
        where: { userId },
        _sum: { points: true },
      });
      if ((balance._sum.points ?? 0) + parsed.data.points < 0) {
        throw new BadRequestException('Customer does not have enough loyalty points.');
      }
    }
    return this.prisma.loyaltyTransaction.create({
      data: {
        userId,
        points: parsed.data.points,
        reason: parsed.data.reason,
        ...(parsed.data.orderId ? { orderId: parsed.data.orderId } : {}),
        createdById: actor.sub,
      },
    });
  }

  @Get('tickets')
  tickets() {
    return this.prisma.supportTicket.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: { id: true, name: true, email: true, phone: true } } },
    });
  }

  @Patch('tickets/:id')
  async updateTicket(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = updateTicketSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const existing = await this.prisma.supportTicket.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Support ticket not found.');
    return this.prisma.supportTicket.update({
      where: { id },
      data: {
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(parsed.data.staffNotes !== undefined ? { staffNotes: parsed.data.staffNotes } : {}),
        assignedToId: actor.sub,
      },
    });
  }
}

@Controller('v1/crm')
@UseGuards(AuthGuard)
export class CustomerCrmController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('loyalty')
  async myLoyalty(@CurrentUser() user: AuthUser) {
    const transactions = await this.prisma.loyaltyTransaction.findMany({
      where: { userId: user.sub },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const balance = transactions.reduce((sum, t) => sum + t.points, 0);
    return { balance, transactions };
  }

  @Get('tickets')
  myTickets(@CurrentUser() user: AuthUser) {
    return this.prisma.supportTicket.findMany({
      where: { userId: user.sub },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Post('tickets')
  async createTicket(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = createTicketSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    if (parsed.data.orderId) {
      const order = await this.prisma.order.findFirst({
        where: { id: parsed.data.orderId, userId: user.sub },
        select: { id: true },
      });
      if (!order) throw new BadRequestException('Referenced order not found.');
    }
    return this.prisma.supportTicket.create({
      data: {
        userId: user.sub,
        subject: parsed.data.subject,
        message: parsed.data.message,
        ...(parsed.data.orderId ? { orderId: parsed.data.orderId } : {}),
      },
    });
  }
}
