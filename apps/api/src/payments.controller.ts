import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Optional,
  Post,
  type RawBodyRequest,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { NotificationsService } from './notifications.service';
import { PrismaService } from './prisma.service';

const createGatewayOrderSchema = z
  .object({
    orderId: z.string().cuid(),
  })
  .strict();

const verifyPaymentSchema = z
  .object({
    orderId: z.string().cuid(),
    razorpayOrderId: z.string().min(1).max(100),
    razorpayPaymentId: z.string().min(1).max(100),
    razorpaySignature: z.string().min(1).max(200),
  })
  .strict();

const upiReferenceSchema = z
  .object({
    orderId: z.string().cuid(),
    reference: z
      .string()
      .trim()
      .min(6)
      .max(64)
      .regex(/^[A-Za-z0-9._-]+$/, 'Enter a valid UPI transaction reference.'),
  })
  .strict();

export function verifyRazorpaySignature(
  rawBody: string | Buffer,
  signature: string,
  secret: string,
): boolean {
  if (!signature || !secret || !rawBody || rawBody.length === 0) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return timingSafeEqual(sigBuf, expBuf);
}

export function verifyRazorpayPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string,
  secret: string,
): boolean {
  return verifyRazorpaySignature(`${razorpayOrderId}|${razorpayPaymentId}`, signature, secret);
}

@Controller('v1/payments')
export class PaymentsController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  @Get('methods')
  async methods() {
    const settings = await this.prisma.storeSettings.findUnique({ where: { id: 1 } });
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
    );
    const upiQrImageUrl = process.env.UPI_QR_IMAGE_URL?.trim() || null;
    const manualUpi = Boolean(upiQrImageUrl);
    return {
      payAtStore: settings?.pickupEnabled ?? true,
      cashOnDelivery: settings?.deliveryEnabled ?? false,
      manualUpi,
      razorpay: razorpayConfigured,
      upiQrImageUrl,
      upiInstructions: manualUpi
        ? 'Scan the configured store QR code, pay the exact order total, and submit your UTR/reference. Staff verification is required before the order is marked paid.'
        : null,
    };
  }

  @Post('upi/reference')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async submitUpiReference(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = upiReferenceSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const order = await this.prisma.order.findFirst({
      where: { id: parsed.data.orderId, userId: user.sub },
    });
    if (!order) throw new BadRequestException('Order not found.');
    if (order.paymentMethod !== 'UPI_MANUAL') {
      throw new BadRequestException('UPI reference can only be submitted for Manual UPI orders.');
    }
    if (order.paymentStatus !== 'PENDING') {
      throw new BadRequestException('Order payment is no longer pending.');
    }
    const idempotencyKey = `upi-ref:${order.id}:${parsed.data.reference}`;
    const existing = await this.prisma.paymentTransaction.findUnique({
      where: { idempotencyKey },
    });
    if (existing) {
      return {
        recorded: true,
        orderId: order.id,
        paymentStatus: order.paymentStatus,
        reference: parsed.data.reference,
      };
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.create({
        data: {
          orderId: order.id,
          provider: 'UPI_MANUAL',
          providerPaymentId: parsed.data.reference,
          amountPaise: order.totalPaise,
          status: 'pending_verification',
          idempotencyKey,
        },
      });
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          actorId: user.sub,
          status: order.status,
          note: `Customer submitted UPI reference ${parsed.data.reference}; awaiting staff verification.`,
        },
      });
    });
    return {
      recorded: true,
      orderId: order.id,
      paymentStatus: order.paymentStatus,
      reference: parsed.data.reference,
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

    const existingCreated = await this.prisma.paymentTransaction.findFirst({
      where: { orderId: order.id, provider: 'RAZORPAY', status: 'created' },
      orderBy: { createdAt: 'desc' },
    });
    if (existingCreated?.providerOrderId && existingCreated.amountPaise === order.totalPaise) {
      return {
        keyId,
        razorpayOrderId: existingCreated.providerOrderId,
        amountPaise: order.totalPaise,
      };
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

  @Post('razorpay/verify')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async verifyRazorpayPayment(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret) {
      throw new ServiceUnavailableException('RAZORPAY_KEY_SECRET is not configured.');
    }
    const parsed = verifyPaymentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;

    if (
      !verifyRazorpayPaymentSignature(
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        keySecret,
      )
    ) {
      throw new UnauthorizedException('Invalid Razorpay payment signature.');
    }

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId: user.sub },
    });
    if (!order) throw new BadRequestException('Order not found.');

    const gatewayOrder = await this.prisma.paymentTransaction.findFirst({
      where: { orderId, provider: 'RAZORPAY', providerOrderId: razorpayOrderId },
    });
    if (!gatewayOrder) {
      throw new BadRequestException('Razorpay order does not match this order.');
    }

    const idempotencyKey = `rzp-verify:${razorpayPaymentId}`;
    const existingVerify = await this.prisma.paymentTransaction.findUnique({
      where: { idempotencyKey },
    });
    if (existingVerify) {
      return { verified: true, orderId, paymentStatus: 'PAID' };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.create({
        data: {
          orderId,
          provider: 'RAZORPAY',
          providerOrderId: razorpayOrderId,
          providerPaymentId: razorpayPaymentId,
          amountPaise: order.totalPaise,
          status: 'verified',
          idempotencyKey,
        },
      });
      const updated = await tx.order.updateMany({
        where: { id: orderId, paymentStatus: { in: ['PENDING', 'FAILED'] } },
        data: {
          paymentStatus: 'PAID',
          status: order.status === 'PENDING' ? 'CONFIRMED' : order.status,
        },
      });
      if (updated.count === 1) {
        await tx.orderEvent.create({
          data: {
            orderId,
            actorId: user.sub,
            status: order.status === 'PENDING' ? 'CONFIRMED' : order.status,
            note: `Razorpay payment ${razorpayPaymentId} verified server-side.`,
          },
        });
      }
    });

    return { verified: true, orderId, paymentStatus: 'PAID' };
  }

  @Post('razorpay/webhook')
  @HttpCode(200)
  async razorpayWebhook(
    @Headers('x-razorpay-signature') signature: string | undefined,
    @Headers('x-razorpay-event-id') eventId: string | undefined,
    @Req() request: RawBodyRequest<{ rawBody?: Buffer }>,
    @Body() body: unknown,
  ) {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      throw new ServiceUnavailableException('RAZORPAY_WEBHOOK_SECRET is not configured.');
    }
    if (!request.rawBody || request.rawBody.length === 0) {
      throw new UnauthorizedException('Missing raw webhook request body.');
    }
    if (!signature || !verifyRazorpaySignature(request.rawBody, signature, webhookSecret)) {
      throw new UnauthorizedException('Invalid Razorpay webhook signature.');
    }
    const payload = body as {
      event?: string;
      payload?: {
        payment?: {
          entity?: { id?: string; order_id?: string; amount?: number; status?: string };
        };
        refund?: {
          entity?: { id?: string; payment_id?: string; amount?: number; status?: string };
        };
      };
    };

    const paymentEntity = payload?.payload?.payment?.entity;
    const refundEntity = payload?.payload?.refund?.entity;

    if (payload.event === 'refund.processed' && refundEntity?.payment_id && refundEntity?.id) {
      const idempotencyKey = eventId ? `rzp:${eventId}` : `rzp-refund:${refundEntity.id}`;
      const existing = await this.prisma.paymentTransaction.findUnique({
        where: { idempotencyKey },
      });
      if (existing) return { duplicate: true };
      const origTx = await this.prisma.paymentTransaction.findFirst({
        where: { providerPaymentId: refundEntity.payment_id, provider: 'RAZORPAY' },
      });
      if (!origTx) return { ignored: true };
      const refundAmount = refundEntity.amount ?? origTx.amountPaise;
      await this.prisma.$transaction(async (tx) => {
        await tx.paymentTransaction.create({
          data: {
            orderId: origTx.orderId,
            provider: 'RAZORPAY',
            providerOrderId: origTx.providerOrderId,
            providerPaymentId: refundEntity.payment_id ?? null,
            amountPaise: refundAmount,
            status: 'refunded',
            idempotencyKey,
            rawPayload: body as object,
          },
        });
        const order = await tx.order.findUnique({
          where: { id: origTx.orderId },
          select: { id: true, userId: true, orderNumber: true, totalPaise: true, status: true },
        });
        if (order) {
          const refundedAgg = await tx.paymentTransaction.aggregate({
            where: { orderId: order.id, provider: 'RAZORPAY', status: 'refunded' },
            _sum: { amountPaise: true },
          });
          const totalRefundedPaise = refundedAgg._sum.amountPaise ?? refundAmount;
          if (totalRefundedPaise >= order.totalPaise) {
            await tx.order.updateMany({
              where: { id: order.id, paymentStatus: 'PAID' },
              data: { paymentStatus: 'REFUNDED' },
            });
          }
          await tx.orderEvent.create({
            data: {
              orderId: order.id,
              status: order.status,
              note: `Razorpay refund ${refundEntity.id} processed for ₹${(refundAmount / 100).toFixed(2)}.`,
            },
          });
          await this.notifications
            ?.enqueueOrderNotification({
              userId: order.userId,
              eventType: 'ORDER_REFUNDED',
              title: `Refund processed for ${order.orderNumber}`,
              body: `A refund of ₹${(refundAmount / 100).toFixed(2)} has been processed.`,
            })
            .catch(() => null);
        }
      });
      return { received: true };
    }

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
        const updated = await tx.order.updateMany({
          where: { id: txRecord.orderId, paymentStatus: { in: ['PENDING', 'FAILED'] } },
          data: { paymentStatus: 'PAID' },
        });
        if (updated.count === 1) {
          await tx.orderEvent.create({
            data: {
              orderId: txRecord.orderId,
              status: 'CONFIRMED',
              note: `Razorpay webhook confirmed payment ${paymentEntity.id}.`,
            },
          });
        }
      } else if (payload.event === 'payment.failed') {
        await tx.order.updateMany({
          where: { id: txRecord.orderId, paymentStatus: 'PENDING' },
          data: { paymentStatus: 'FAILED' },
        });
      }
    });
    return { received: true };
  }
}
