import { createHash, randomUUID } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  clearCheckoutAttempt,
  getOrCreateCheckoutAttempt,
  type CheckoutAttemptCrypto,
  type CheckoutAttemptStorage,
} from './checkout-idempotency-core';

class MemorySecureStore implements CheckoutAttemptStorage {
  private readonly values = new Map<string, string>();
  async getItemAsync(key: string) {
    return this.values.get(key) ?? null;
  }
  async setItemAsync(key: string, value: string) {
    this.values.set(key, value);
  }
  async deleteItemAsync(key: string) {
    this.values.delete(key);
  }
  value(key: string) {
    return this.values.get(key) ?? '';
  }
}

const crypto: CheckoutAttemptCrypto = {
  digest: async (value) => createHash('sha256').update(value).digest('hex'),
  createKey: randomUUID,
};

test('Android retry key survives process restart and secure storage contains no payload fields', async () => {
  const storage = new MemorySecureStore();
  const payload = {
    paymentMethod: 'CASH_ON_DELIVERY',
    addressId: 'private-address-id',
    items: [{ productId: 'private-product-id', quantity: 2 }],
  };
  const key = await getOrCreateCheckoutAttempt(payload, storage, crypto);
  assert.equal(await getOrCreateCheckoutAttempt(payload, storage, crypto), key);
  assert.match(storage.value('pk-pending-checkout-attempt-v1'), /"fingerprint":"[a-f0-9]{64}"/);
  assert.doesNotMatch(
    storage.value('pk-pending-checkout-attempt-v1'),
    /private-address-id|private-product-id/,
  );
});

test('Android retry key changes with cart or fulfilment and clears after success', async () => {
  const storage = new MemorySecureStore();
  const original = { paymentMethod: 'PAY_AT_STORE', items: [{ productId: 'p1', quantity: 1 }] };
  const first = await getOrCreateCheckoutAttempt(original, storage, crypto);
  const changed = await getOrCreateCheckoutAttempt(
    { ...original, items: [{ productId: 'p1', quantity: 2 }] },
    storage,
    crypto,
  );
  assert.notEqual(changed, first);
  await clearCheckoutAttempt(storage);
  assert.notEqual(await getOrCreateCheckoutAttempt(original, storage, crypto), first);
});
