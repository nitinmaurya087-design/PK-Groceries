import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { clearPendingCheckoutKey, getPendingCheckoutKey } from './checkout-idempotency';

class MemoryStorage {
  private readonly values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}

test('pending checkout identity survives reload and stores no raw cart or address data', async () => {
  const storage = new MemoryStorage() as unknown as Storage;
  const payload = {
    method: 'CASH_ON_DELIVERY',
    addressId: 'private-address-id',
    items: [{ productId: 'private-product-id', quantity: 2 }],
  };
  const firstKey = await getPendingCheckoutKey(payload, storage);
  const serialized = storage.getItem('pk-pending-checkout-attempt:v1') ?? '';
  assert.match(serialized, /^[^]*"fingerprint":"[a-f0-9]{64}"[^]*$/);
  assert.doesNotMatch(serialized, /private-address-id|private-product-id/);
  assert.equal(await getPendingCheckoutKey(payload, storage), firstKey);
});

test('changed cart or fulfilment replaces the retry key; successful checkout clears it', async () => {
  const storage = new MemoryStorage() as unknown as Storage;
  const original = { method: 'PAY_AT_STORE', items: [{ productId: 'product', quantity: 1 }] };
  const firstKey = await getPendingCheckoutKey(original, storage);
  const changedKey = await getPendingCheckoutKey(
    {
      ...original,
      items: [{ productId: 'product', quantity: 2 }],
    },
    storage,
  );
  assert.notEqual(changedKey, firstKey);
  clearPendingCheckoutKey(storage);
  assert.notEqual(await getPendingCheckoutKey(original, storage), firstKey);
});
