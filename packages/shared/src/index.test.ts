import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  deliverySettingsSchema,
  loginSchema,
  passwordSchema,
  phoneSchema,
  productQuerySchema,
  registerSchema,
} from './index';

describe('shared request schemas', () => {
  it('accepts valid Indian phone numbers and rejects short values', () => {
    assert.equal(phoneSchema.safeParse('9780419971').success, true);
    assert.equal(phoneSchema.safeParse('12345').success, false);
  });
  it('requires a long password and valid email at registration', () => {
    assert.equal(passwordSchema.safeParse('a-secure-demo-password').success, true);
    assert.equal(
      registerSchema.safeParse({
        name: 'Karan Kamal',
        email: 'john@example.com',
        phone: '9780419971',
        password: 'a-secure-demo-password',
      }).success,
      true,
    );
    assert.equal(
      registerSchema.safeParse({
        name: 'A',
        email: 'not-an-email',
        phone: '9780419971',
        password: 'short',
      }).success,
      false,
    );
  });
  it('applies safe catalog pagination defaults and caps', () => {
    assert.deepEqual(productQuerySchema.parse({}), { page: 1, pageSize: 24 });
    assert.equal(productQuerySchema.safeParse({ pageSize: 1000 }).success, false);
  });
  it('rejects empty credentials without inventing an auth result', () => {
    assert.equal(loginSchema.safeParse({ identifier: '', password: '' }).success, false);
  });
  it('requires a configured service area before delivery can be enabled', () => {
    assert.equal(
      deliverySettingsSchema.safeParse({
        serviceablePincodes: [],
        deliveryChargePaise: 0,
        minimumOrderPaise: 0,
        pickupEnabled: true,
        deliveryEnabled: true,
      }).success,
      false,
    );
    assert.deepEqual(
      deliverySettingsSchema.parse({
        serviceablePincodes: ['227813', '227813'],
        deliveryChargePaise: 0,
        minimumOrderPaise: 0,
        pickupEnabled: true,
        deliveryEnabled: true,
      }).serviceablePincodes,
      ['227813'],
    );
  });
});
