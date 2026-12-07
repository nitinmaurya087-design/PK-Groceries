import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { Module, UnauthorizedException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  PaymentsController,
  verifyRazorpayPaymentSignature,
  verifyRazorpaySignature,
} from './payments.controller';
import { PrismaService } from './prisma.service';
import { AuthGuard } from './auth/auth.guard';

test('verifyRazorpaySignature accepts valid HMAC-SHA256 from string or Buffer and rejects tampered/empty payloads', () => {
  const secret = 'test-razorpay-webhook-secret';
  const payload = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_123' } } },
  });
  const buf = Buffer.from(payload, 'utf8');
  const validSig = createHmac('sha256', secret).update(buf).digest('hex');

  assert.equal(verifyRazorpaySignature(buf, validSig, secret), true);
  assert.equal(verifyRazorpaySignature(payload, validSig, secret), true);
  assert.equal(
    verifyRazorpaySignature(Buffer.from(payload + ' ', 'utf8'), validSig, secret),
    false,
  );
  assert.equal(verifyRazorpaySignature(Buffer.alloc(0), validSig, secret), false);
  assert.equal(verifyRazorpaySignature(payload, 'invalid', secret), false);
  assert.equal(verifyRazorpaySignature(payload, validSig, ''), false);
});

test('verifyRazorpayPaymentSignature verifies order_id|payment_id HMAC-SHA256', () => {
  const secret = 'test-razorpay-key-secret';
  const rzpOrderId = 'order_test_123';
  const rzpPaymentId = 'pay_test_456';
  const sig = createHmac('sha256', secret).update(`${rzpOrderId}|${rzpPaymentId}`).digest('hex');

  assert.equal(verifyRazorpayPaymentSignature(rzpOrderId, rzpPaymentId, sig, secret), true);
  assert.equal(verifyRazorpayPaymentSignature(rzpOrderId, 'pay_tampered', sig, secret), false);
  assert.equal(verifyRazorpayPaymentSignature(rzpOrderId, rzpPaymentId, 'bad_sig', secret), false);
});

test('PaymentsController.razorpayWebhook rejects missing rawBody without falling back to JSON.stringify', async () => {
  const prevSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'test-webhook-secret';
  try {
    const controller = new PaymentsController({} as unknown as PrismaService);
    const body = { event: 'payment.captured' };
    const sig = createHmac('sha256', 'test-webhook-secret')
      .update(JSON.stringify(body))
      .digest('hex');

    await assert.rejects(
      () => controller.razorpayWebhook(sig, 'evt_missing_raw', {}, body),
      (err: unknown) => err instanceof UnauthorizedException,
    );
  } finally {
    if (prevSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevSecret;
  }
});

test('Nest rawBody: true verifies exact raw bytes with arbitrary whitespace, handles duplicates, and keeps JSON parsing working', async () => {
  const prevSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const secret = 'test-webhook-secret-http';
  process.env.RAZORPAY_WEBHOOK_SECRET = secret;

  const seenKeys = new Set<string>();
  const mockPrisma = {
    storeSettings: {
      findUnique: async () => ({ pickupEnabled: true, deliveryEnabled: false }),
    },
    paymentTransaction: {
      findUnique: async ({ where }: { where: { idempotencyKey: string } }) =>
        seenKeys.has(where.idempotencyKey) ? { id: 'tx_existing' } : null,
      findFirst: async () => ({
        id: 'tx_1',
        orderId: 'ord_1',
        providerOrderId: 'order_rzp_1',
        amountPaise: 5000,
      }),
    },
    $transaction: async (
      fn: (tx: {
        paymentTransaction: {
          create: (args: { data: { idempotencyKey: string } }) => Promise<void>;
        };
        order: { updateMany: () => Promise<{ count: number }> };
        orderEvent: { create: () => Promise<void> };
      }) => Promise<void>,
    ) => {
      await fn({
        paymentTransaction: {
          create: async ({ data }) => {
            seenKeys.add(data.idempotencyKey);
          },
        },
        order: { updateMany: async () => ({ count: 1 }) },
        orderEvent: { create: async () => {} },
      });
    },
  };

  @Module({
    controllers: [PaymentsController],
    providers: [
      { provide: PrismaService, useValue: mockPrisma },
      { provide: AuthGuard, useValue: { canActivate: () => true } },
    ],
  })
  class TestPaymentsModule {}

  const app = await NestFactory.create(TestPaymentsModule, { logger: false, rawBody: true });
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const base = `http://127.0.0.1:${port}`;

  try {
    // Pretty-printed JSON with extra whitespace and reordered keys (differs from JSON.stringify(body))
    const rawPrettyPayload =
      '{\n  "payload": {\n    "payment": {\n      "entity": {\n        "status": "captured",\n        "amount": 5000,\n        "order_id": "order_rzp_1",\n        "id": "pay_rzp_1"\n      }\n    }\n  },\n  "event": "payment.captured"\n}';
    const validSig = createHmac('sha256', secret).update(rawPrettyPayload, 'utf8').digest('hex');

    const okRes = await fetch(`${base}/v1/payments/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validSig,
        'x-razorpay-event-id': 'evt_raw_1',
      },
      body: rawPrettyPayload,
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), { received: true });

    // Duplicate webhook event returns { duplicate: true } idempotently
    const dupRes = await fetch(`${base}/v1/payments/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validSig,
        'x-razorpay-event-id': 'evt_raw_1',
      },
      body: rawPrettyPayload,
    });
    assert.equal(dupRes.status, 200);
    assert.deepEqual(await dupRes.json(), { duplicate: true });

    // Invalid signature is rejected with 401
    const badRes = await fetch(`${base}/v1/payments/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': '0'.repeat(64),
        'x-razorpay-event-id': 'evt_raw_2',
      },
      body: rawPrettyPayload,
    });
    assert.equal(badRes.status, 401);

    // Normal JSON route continues working alongside rawBody: true
    const methodsRes = await fetch(`${base}/v1/payments/methods`);
    assert.equal(methodsRes.status, 200);
    const methodsBody = (await methodsRes.json()) as { payAtStore?: boolean };
    assert.equal(methodsBody.payAtStore, true);
  } finally {
    await app.close();
    if (prevSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevSecret;
  }
});

test('PaymentsController UPI methods validation and reference submission never auto-marks PAID', async () => {
  const prevQr = process.env.UPI_QR_IMAGE_URL;
  let updatedOrderStatus = false;
  const createdEvents: Array<{ note?: string }> = [];
  const createdTxs: Array<{ provider: string; status: string; providerPaymentId?: string | null }> =
    [];

  const mockPrisma = {
    storeSettings: {
      findUnique: async () => ({ id: 1, pickupEnabled: true, deliveryEnabled: true }),
    },
    order: {
      findFirst: async () => ({
        id: 'cm1234567890abcdef1234567',
        userId: 'user-1',
        paymentMethod: 'UPI_MANUAL',
        paymentStatus: 'PENDING',
        status: 'PENDING',
        totalPaise: 25000,
      }),
    },
    paymentTransaction: {
      findUnique: async () => null,
      create: async (args: { data: (typeof createdTxs)[number] }) => {
        createdTxs.push(args.data);
        return args.data;
      },
    },
    orderEvent: {
      create: async (args: { data: (typeof createdEvents)[number] }) => {
        createdEvents.push(args.data);
        return args.data;
      },
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        paymentTransaction: {
          create: async (args: { data: (typeof createdTxs)[number] }) => {
            createdTxs.push(args.data);
            return args.data;
          },
        },
        orderEvent: {
          create: async (args: { data: (typeof createdEvents)[number] }) => {
            createdEvents.push(args.data);
            return args.data;
          },
        },
        order: {
          updateMany: async () => {
            updatedOrderStatus = true;
            return { count: 1 };
          },
        },
      }),
  } as never;

  const controller = new PaymentsController(mockPrisma);

  try {
    delete process.env.UPI_QR_IMAGE_URL;
    const unconfigured = await controller.methods();
    assert.equal(unconfigured.manualUpi, false);
    assert.equal(unconfigured.upiQrImageUrl, null);

    process.env.UPI_QR_IMAGE_URL = 'https://cdn.example.com/store-upi-qr.png';
    const configured = await controller.methods();
    assert.equal(configured.manualUpi, true);
    assert.equal(configured.upiQrImageUrl, 'https://cdn.example.com/store-upi-qr.png');
    assert.ok(configured.upiInstructions);

    const refResult = await controller.submitUpiReference(
      { sub: 'user-1', role: 'CUSTOMER', sessionId: 'sess-1' },
      { orderId: 'cm1234567890abcdef1234567', reference: 'UTR409812345678' },
    );
    assert.equal(refResult.recorded, true);
    assert.equal(refResult.paymentStatus, 'PENDING');
    assert.equal(updatedOrderStatus, false);
    assert.equal(createdTxs[0]?.provider, 'UPI_MANUAL');
    assert.equal(createdTxs[0]?.status, 'pending_verification');
    assert.equal(createdTxs[0]?.providerPaymentId, 'UTR409812345678');
    assert.ok(createdEvents[0]?.note?.includes('UTR409812345678'));
  } finally {
    if (prevQr === undefined) delete process.env.UPI_QR_IMAGE_URL;
    else process.env.UPI_QR_IMAGE_URL = prevQr;
  }
});

test('PaymentsController createRazorpayOrder, verifyRazorpayPayment, and refund webhook handle test-mode flows', async () => {
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const prevWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const prevFetch = globalThis.fetch;

  const txs: Array<Record<string, unknown>> = [];
  const events: Array<Record<string, unknown>> = [];
  let orderPaymentStatus = 'PENDING';

  const mockPrisma = {
    order: {
      findFirst: async () => ({
        id: 'cm1234567890abcdef1234567',
        userId: 'user-1',
        orderNumber: 'PKG-TEST-1',
        totalPaise: 50000,
        status: 'PENDING',
        paymentStatus: orderPaymentStatus,
      }),
      findUnique: async () => ({
        id: 'cm1234567890abcdef1234567',
        userId: 'user-1',
        orderNumber: 'PKG-TEST-1',
        totalPaise: 50000,
        status: 'CONFIRMED',
      }),
    },
    paymentTransaction: {
      findFirst: async (args: {
        where: { status?: string; providerOrderId?: string; providerPaymentId?: string };
      }) => {
        if (args.where.status === 'created') return null;
        if (args.where.providerOrderId === 'order_rzp_1') {
          return {
            orderId: 'cm1234567890abcdef1234567',
            providerOrderId: 'order_rzp_1',
            amountPaise: 50000,
          };
        }
        if (args.where.providerPaymentId === 'pay_rzp_1') {
          return {
            orderId: 'cm1234567890abcdef1234567',
            providerOrderId: 'order_rzp_1',
            providerPaymentId: 'pay_rzp_1',
            amountPaise: 50000,
          };
        }
        return null;
      },
      findUnique: async (args: { where: { idempotencyKey: string } }) =>
        txs.find((t) => t.idempotencyKey === args.where.idempotencyKey) ?? null,
      create: async (args: { data: Record<string, unknown> }) => {
        txs.push(args.data);
        return args.data;
      },
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        paymentTransaction: {
          aggregate: async () => ({
            _sum: {
              amountPaise: txs
                .filter((t) => t.status === 'refunded')
                .reduce((sum, t) => sum + Number(t.amountPaise ?? 0), 0),
            },
          }),
          create: async (args: { data: Record<string, unknown> }) => {
            txs.push(args.data);
            return args.data;
          },
        },
        order: {
          findUnique: async () => ({
            id: 'cm1234567890abcdef1234567',
            userId: 'user-1',
            orderNumber: 'PKG-TEST-1',
            totalPaise: 50000,
            status: 'CONFIRMED',
          }),
          updateMany: async (args: { data: { paymentStatus?: string } }) => {
            if (args.data.paymentStatus) orderPaymentStatus = args.data.paymentStatus;
            return { count: 1 };
          },
        },
        orderEvent: {
          create: async (args: { data: Record<string, unknown> }) => {
            events.push(args.data);
            return args.data;
          },
        },
      }),
  } as never;

  const controller = new PaymentsController(mockPrisma);

  try {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    await assert.rejects(
      () =>
        controller.createRazorpayOrder(
          { sub: 'user-1', role: 'CUSTOMER', sessionId: 'sess-1' },
          { orderId: 'cm1234567890abcdef1234567' },
        ),
      /not configured/,
    );

    process.env.RAZORPAY_KEY_ID = 'rzp_test_mock_id';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_mock_secret';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_secret';

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ id: 'order_rzp_1', amount: 50000, status: 'created' }), {
        status: 200,
      })) as typeof fetch;

    const created = await controller.createRazorpayOrder(
      { sub: 'user-1', role: 'CUSTOMER', sessionId: 'sess-1' },
      { orderId: 'cm1234567890abcdef1234567' },
    );
    assert.equal(created.razorpayOrderId, 'order_rzp_1');
    assert.equal(created.amountPaise, 50000);

    // Invalid verify signature rejected
    await assert.rejects(
      () =>
        controller.verifyRazorpayPayment(
          { sub: 'user-1', role: 'CUSTOMER', sessionId: 'sess-1' },
          {
            orderId: 'cm1234567890abcdef1234567',
            razorpayOrderId: 'order_rzp_1',
            razorpayPaymentId: 'pay_rzp_1',
            razorpaySignature: '0'.repeat(64),
          },
        ),
      /Invalid Razorpay payment signature/,
    );

    // Valid verify signature succeeds and is idempotent
    const validVerifySig = createHmac('sha256', 'rzp_test_mock_secret')
      .update('order_rzp_1|pay_rzp_1')
      .digest('hex');
    const verified = await controller.verifyRazorpayPayment(
      { sub: 'user-1', role: 'CUSTOMER', sessionId: 'sess-1' },
      {
        orderId: 'cm1234567890abcdef1234567',
        razorpayOrderId: 'order_rzp_1',
        razorpayPaymentId: 'pay_rzp_1',
        razorpaySignature: validVerifySig,
      },
    );
    assert.equal(verified.verified, true);
    assert.equal(orderPaymentStatus, 'PAID');

    const verifiedDup = await controller.verifyRazorpayPayment(
      { sub: 'user-1', role: 'CUSTOMER', sessionId: 'sess-1' },
      {
        orderId: 'cm1234567890abcdef1234567',
        razorpayOrderId: 'order_rzp_1',
        razorpayPaymentId: 'pay_rzp_1',
        razorpaySignature: validVerifySig,
      },
    );
    assert.equal(verifiedDup.verified, true);

    // Refund webhook updates order paymentStatus to REFUNDED
    const refundPayload = {
      event: 'refund.processed',
      payload: {
        refund: {
          entity: { id: 'rfnd_1', payment_id: 'pay_rzp_1', amount: 50000, status: 'processed' },
        },
      },
    };
    const rawRefund = Buffer.from(JSON.stringify(refundPayload));
    const refundSig = createHmac('sha256', 'whsec_test_secret').update(rawRefund).digest('hex');
    const refundRes = await controller.razorpayWebhook(
      refundSig,
      'evt_refund_1',
      { rawBody: rawRefund } as never,
      refundPayload,
    );
    assert.deepEqual(refundRes, { received: true });
    assert.equal(orderPaymentStatus, 'REFUNDED');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    if (prevWebhookSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhookSecret;
  }
});
