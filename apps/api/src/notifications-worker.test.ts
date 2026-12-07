import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_NOTIFICATION_ATTEMPTS,
  NotificationsWorkerService,
  computeBackoffMs,
} from './notifications-worker.service';

test('computeBackoffMs increases exponentially', () => {
  assert.equal(computeBackoffMs(1), 30_000);
  assert.equal(computeBackoffMs(2), 60_000);
  assert.equal(computeBackoffMs(3), 120_000);
});

test('applyOutcome schedules retry on transient failure and dead-letters at max attempts', async () => {
  const updates: Array<{ id: string; data: Record<string, unknown> }> = [];
  const fakePrisma = {
    notificationOutbox: {
      update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
        updates.push({ id: args.where.id, data: args.data });
        return args.data;
      },
    },
  };
  const worker = new NotificationsWorkerService(fakePrisma as never);

  await worker.applyOutcome('n1', 1, { status: 'FAILED', error: 'timeout' });
  assert.equal(updates[0]?.data.status, 'PENDING');
  assert.ok(updates[0]?.data.nextAttemptAt instanceof Date);

  await worker.applyOutcome('n1', MAX_NOTIFICATION_ATTEMPTS, {
    status: 'FAILED',
    error: 'permanent failure',
  });
  assert.equal(updates[1]?.data.status, 'FAILED');
  assert.ok(updates[1]?.data.deadLetteredAt instanceof Date);

  await worker.applyOutcome('n2', 1, { status: 'SENT', providerMessageId: 'msg_1' });
  assert.equal(updates[2]?.data.status, 'SENT');
  assert.equal(updates[2]?.data.providerMessageId, 'msg_1');
});

import { formatWhatsAppPhone } from './notifications-worker.service';

test('formatWhatsAppPhone normalizes 10-digit Indian numbers and rejects invalid values', () => {
  assert.equal(formatWhatsAppPhone('9876543210'), '919876543210');
  assert.equal(formatWhatsAppPhone('+91 98765 43210'), '919876543210');
  assert.equal(formatWhatsAppPhone('12345'), null);
});

test('defaultDispatch handles mocked EMAIL, PUSH (with DeviceNotRegistered cleanup), and WHATSAPP', async () => {
  const prevFetch = globalThis.fetch;
  const prevSmtpUrl = process.env.SMTP_WEBHOOK_URL;
  const prevExpo = process.env.EXPO_ACCESS_TOKEN;
  const prevWaToken = process.env.WHATSAPP_CLOUD_TOKEN;
  const prevWaPhone = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const prevWaTemplate = process.env.WHATSAPP_TEMPLATE_NAME;

  const deletedTokens: string[] = [];
  const fakePrisma = {
    pushDeviceToken: {
      deleteMany: async (args: { where: { token: { in: string[] } } }) => {
        deletedTokens.push(...args.where.token.in);
        return { count: args.where.token.in.length };
      },
    },
  };
  const worker = new NotificationsWorkerService(fakePrisma as never);

  try {
    // 1. EMAIL via mocked SMTP webhook
    process.env.SMTP_WEBHOOK_URL = 'https://mail-relay.example.com/send';
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ messageId: 'email_123' }), { status: 200 })) as typeof fetch;

    const emailRes = await worker.defaultDispatch({
      id: 'n-email',
      channel: 'EMAIL',
      title: 'Order Confirmed',
      body: 'Your order PKG-1 is confirmed.',
      userEmail: 'buyer@example.com',
      userPhone: null,
      pushTokens: [],
    });
    assert.deepEqual(emailRes, { status: 'SENT', providerMessageId: 'email_123' });

    // 2. PUSH via mocked Expo Push API with DeviceNotRegistered cleanup
    process.env.EXPO_ACCESS_TOKEN = 'expo_mock_token';
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          data: [
            { status: 'ok', id: 'ticket_ok_1' },
            { status: 'error', details: { error: 'DeviceNotRegistered' } },
          ],
        }),
        { status: 200 },
      )) as typeof fetch;

    const pushRes = await worker.defaultDispatch({
      id: 'n-push',
      channel: 'PUSH',
      title: 'Order Dispatched',
      body: 'Out for delivery.',
      userEmail: null,
      userPhone: null,
      pushTokens: ['ExponentPushToken[valid123456]', 'ExponentPushToken[stale123456]'],
    });
    assert.deepEqual(pushRes, { status: 'SENT', providerMessageId: 'ticket_ok_1' });
    assert.deepEqual(deletedTokens, ['ExponentPushToken[stale123456]']);

    // 3. WHATSAPP via mocked Meta Graph API with template
    process.env.WHATSAPP_CLOUD_TOKEN = 'wa_mock_token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1234567890';
    process.env.WHATSAPP_TEMPLATE_NAME = 'order_update';
    let capturedWaBody: Record<string, unknown> | null = null;
    globalThis.fetch = (async (_url, init) => {
      capturedWaBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.123' }] }), { status: 200 });
    }) as typeof fetch;

    const waRes = await worker.defaultDispatch({
      id: 'n-wa',
      channel: 'WHATSAPP',
      title: 'Order PKG-1',
      body: 'Delivered',
      userEmail: null,
      userPhone: '9876543210',
      pushTokens: [],
    });
    assert.deepEqual(waRes, { status: 'SENT', providerMessageId: 'wamid.123' });
    assert.equal(capturedWaBody?.['to'], '919876543210');
    assert.equal(capturedWaBody?.['type'], 'template');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevSmtpUrl === undefined) delete process.env.SMTP_WEBHOOK_URL;
    else process.env.SMTP_WEBHOOK_URL = prevSmtpUrl;
    if (prevExpo === undefined) delete process.env.EXPO_ACCESS_TOKEN;
    else process.env.EXPO_ACCESS_TOKEN = prevExpo;
    if (prevWaToken === undefined) delete process.env.WHATSAPP_CLOUD_TOKEN;
    else process.env.WHATSAPP_CLOUD_TOKEN = prevWaToken;
    if (prevWaPhone === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    else process.env.WHATSAPP_PHONE_NUMBER_ID = prevWaPhone;
    if (prevWaTemplate === undefined) delete process.env.WHATSAPP_TEMPLATE_NAME;
    else process.env.WHATSAPP_TEMPLATE_NAME = prevWaTemplate;
  }
});
