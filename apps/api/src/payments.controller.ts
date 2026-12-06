import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { PrismaService } from './prisma.service';

const createGatewayOrderSchema = z
  .object({
    orderId: z.string().cuid(),
  })
  .strict();

export function verifyRazorpaySignature(
  rawBody: string,
  signature: string,
  secret: string,
): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return timingSafeEqual(sigBuf, expBuf);
}

@Controller('v1/payments')
export class PaymentsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('methods')
  async methods() {
    const settings = await this.prisma.storeSettings.findUnique({ where: { id: 1 } });
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
    );
    const manualUpiConfigured = Boolean(process.env.UPI_QR_IMAGE_URL?.trim());
    return {
      payAtStore: settings?.pickupEnabled ?? true,
      cashOnDelivery: settings?.deliveryEnabled ?? false,
      manualUpi: Boolean(settings?.deliveryEnabled && manualUpiConfigured),
      razorpay: razorpayConfigured,
    };
  }

  @Post('razorpay/create-order')
  @UseGuards(AuthGuard)
  async createRazorpayOrder(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) {
      throw new ServiceUnavailableException(
        'Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured.',
      );
    }
    const parsed = createGatewayOrderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const order = await this.prisma.order.findFirst({
      where: { id: parsed.data.orderId, userId: user.sub },
    });
    if (!order) throw new BadRequestException('Order not found.');
    if (order.paymentStatus === 'PAID') {
      throw new BadRequestException('Order is already paid.');
    }

    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: order.totalPaise,
        currency: 'INR',
        receipt: order.orderNumber,
      }),
    });
    if (!response.ok) {
      throw new ServiceUnavailableException('Payment gateway order creation failed.');
    }
    const razorpayOrder = (await response.json()) as { id: string; amount: number; status: string };
    await this.prisma.paymentTransaction.create({
      data: {
        orderId: order.id,
        provider: 'RAZORPAY',
        providerOrderId: razorpayOrder.id,
        amountPaise: order.totalPaise,
        status: razorpayOrder.status ?? 'created',
      },
    });
    return { keyId, razorpayOrderId: razorpayOrder.id, amountPaise: order.totalPaise };
  }

  @Post('razorpay/webhook')
  @HttpCode(200)
  async razorpayWebhook(
    @Headers('x-razorpay-signature') signature: string | undefined,
    @Headers('x-razorpay-event-id') eventId: string | undefined,
    @Body() body: unknown,
  ) {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      throw new ServiceUnavailableException('RAZORPAY_WEBHOOK_SECRET is not configured.');
    }
    const raw = JSON.stringify(body);
    if (!signature || !verifyRazorpaySignature(raw, signature, webhookSecret)) {
      throw new UnauthorizedException('Invalid Razorpay webhook signature.');
    }
    const payload = body as {
      event?: string;
      payload?: {
        payment?: {
          entity?: { id?: string; order_id?: string; amount?: number; status?: string };
        };
      };
    };
    const paymentEntity = payload?.payload?.payment?.entity;
    if (!paymentEntity?.order_id || !paymentEntity?.id) {
      return { ignored: true };
    }
    const idempotencyKey = eventId ? `rzp:${eventId}` : `rzp:${paymentEntity.id}:${payload.event}`;
    const existing = await this.prisma.paymentTransaction.findUnique({
      where: { idempotencyKey },
    });
    if (existing) return { duplicate: true };

    const txRecord = await this.prisma.paymentTransaction.findFirst({
      where: { providerOrderId: paymentEntity.order_id, provider: 'RAZORPAY' },
    });
    if (!txRecord) return { ignored: true };

    await this.prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.create({
        data: {
          orderId: txRecord.orderId,
          provider: 'RAZORPAY',
          providerOrderId: paymentEntity.order_id ?? null,
          providerPaymentId: paymentEntity.id ?? null,
          amountPaise: paymentEntity.amount ?? txRecord.amountPaise,
          status: paymentEntity.status ?? payload.event ?? 'captured',
          idempotencyKey,
          rawPayload: body as object,
        },
      });
      if (payload.event === 'payment.captured' && paymentEntity.status === 'captured') {
        await tx.order.updateMany({
          where: { id: txRecord.orderId, paymentStatus: 'PENDING' },
          data: { paymentStatus: 'PAID' },
        });
      }
    });
    return { received: true };
  }
}
