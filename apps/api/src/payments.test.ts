import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { verifyRazorpaySignature } from './payments.controller';

test('verifyRazorpaySignature accepts valid HMAC-SHA256 and rejects tampered payloads', () => {
  const secret = 'test-razorpay-webhook-secret';
  const payload = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_123' } } },
  });
  const validSig = createHmac('sha256', secret).update(payload).digest('hex');

  assert.equal(verifyRazorpaySignature(payload, validSig, secret), true);
  assert.equal(verifyRazorpaySignature(payload + ' ', validSig, secret), false);
  assert.equal(verifyRazorpaySignature(payload, 'invalid', secret), false);
  assert.equal(verifyRazorpaySignature(payload, validSig, ''), false);
});
