import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { Roles } from './auth/roles';
import { RolesGuard } from './auth/roles.guard';
import { PrismaService } from './prisma.service';

const couponCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^[A-Za-z0-9_-]+$/, 'Code must contain only letters, numbers, _ or -.'),
    description: z.string().trim().max(250).optional().nullable(),
    discountType: z.enum(['PERCENT', 'FLAT_PAISE']),
    discountValue: z.number().int().min(1).max(10000000),
    minOrderPaise: z.number().int().min(0).max(100000000).default(0),
    maxDiscountPaise: z.number().int().min(1).max(100000000).optional().nullable(),
    isActive: z.boolean().default(true),
    expiresAt: z.string().datetime().optional().nullable(),
    usageLimit: z.number().int().min(1).max(1000000).optional().nullable(),
  })
  .strict()
  .refine(
    (d) => !(d.discountType === 'PERCENT' && d.discountValue > 100),
    'Percentage discount cannot exceed 100%.',
  );

const couponUpdateSchema = z
  .object({
    description: z.string().trim().max(250).optional().nullable(),
    isActive: z.boolean().optional(),
    minOrderPaise: z.number().int().min(0).max(100000000).optional(),
    maxDiscountPaise: z.number().int().min(1).max(100000000).optional().nullable(),
    expiresAt: z.string().datetime().optional().nullable(),
    usageLimit: z.number().int().min(1).max(1000000).optional().nullable(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'At least one field is required.');

const validateCouponSchema = z
  .object({
    code: z.string().trim().min(1).max(32),
    subtotalPaise: z.number().int().min(0).max(1000000000),
  })
  .strict();

@Controller('v1')
export class CouponsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('admin/coupons')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  list() {
    return this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  }

  @Post('admin/coupons')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  async create(@Body() body: unknown) {
    const parsed = couponCreateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const code = parsed.data.code.toUpperCase();
    const existing = await this.prisma.coupon.findUnique({ where: { code }, select: { id: true } });
    if (existing) throw new ConflictException('A coupon with this code already exists.');
    return this.prisma.coupon.create({
      data: {
        code,
        ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        minOrderPaise: parsed.data.minOrderPaise,
        ...(parsed.data.maxDiscountPaise !== undefined
          ? { maxDiscountPaise: parsed.data.maxDiscountPaise }
          : {}),
        isActive: parsed.data.isActive,
        ...(parsed.data.expiresAt ? { expiresAt: new Date(parsed.data.expiresAt) } : {}),
        ...(parsed.data.usageLimit !== undefined ? { usageLimit: parsed.data.usageLimit } : {}),
      },
    });
  }

  @Patch('admin/coupons/:id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  async update(@Param('id') id: string, @Body() body: unknown) {
    const parsed = couponUpdateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const existing = await this.prisma.coupon.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new NotFoundException('Coupon not found.');
    return this.prisma.coupon.update({
      where: { id },
      data: {
        ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        ...(parsed.data.minOrderPaise !== undefined
          ? { minOrderPaise: parsed.data.minOrderPaise }
          : {}),
        ...(parsed.data.maxDiscountPaise !== undefined
          ? { maxDiscountPaise: parsed.data.maxDiscountPaise }
          : {}),
        ...(parsed.data.expiresAt !== undefined
          ? { expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null }
          : {}),
        ...(parsed.data.usageLimit !== undefined ? { usageLimit: parsed.data.usageLimit } : {}),
      },
    });
  }

  @Post('coupons/validate')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async validate(@Body() body: unknown) {
    const parsed = validateCouponSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const coupon = await this.prisma.coupon.findUnique({
      where: { code: parsed.data.code.toUpperCase() },
    });
    if (!coupon || !coupon.isActive) {
      throw new BadRequestException('Coupon code is invalid or inactive.');
    }
    if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Coupon has expired.');
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit has been reached.');
    }
    if (parsed.data.subtotalPaise < coupon.minOrderPaise) {
      throw new BadRequestException(
        `Minimum order of ₹${(coupon.minOrderPaise / 100).toFixed(2)} required for this coupon.`,
      );
    }
    let discountPaise =
      coupon.discountType === 'PERCENT'
        ? Math.floor((parsed.data.subtotalPaise * coupon.discountValue) / 100)
        : coupon.discountValue;
    if (coupon.maxDiscountPaise !== null) {
      discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
    }
    discountPaise = Math.min(discountPaise, parsed.data.subtotalPaise);
    return {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountPaise,
    };
  }
}
