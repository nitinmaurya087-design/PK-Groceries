import assert from 'node:assert/strict';
import test from 'node:test';
import { canProceedToCheckout, createCatalogueCache } from './offline-cache';

test('offline cache records timestamp and disables checkout while offline', () => {
  const cache = createCatalogueCache(
    [
      {
        id: 'p1',
        slug: 'wheat-atta',
        name: 'Whole Wheat Atta',
        unitLabel: '5 kg',
        pricePaise: 25000,
        stockQty: 10,
        isDemo: false,
      },
    ],
    new Date('2026-12-06T12:00:00Z'),
  );
  assert.equal(cache.cachedAt, '2026-12-06T12:00:00.000Z');
  assert.equal(cache.items.length, 1);

  const offlineCheck = canProceedToCheckout(true, 2);
  assert.equal(offlineCheck.allowed, false);
  assert.ok(offlineCheck.reason?.includes('Offline mode'));

  const onlineCheck = canProceedToCheckout(false, 2);
  assert.equal(onlineCheck.allowed, true);
});
