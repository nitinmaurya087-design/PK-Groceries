import assert from 'node:assert/strict';
import test from 'node:test';
import { allocateFefoBatches } from './batch-fefo';

test('allocateFefoBatches selects earliest non-expired, non-quarantined batches first', () => {
  const now = new Date('2026-12-06T00:00:00Z');
  const batches = [
    {
      id: 'expired',
      remainingQty: 50,
      expiryDate: new Date('2026-12-01T00:00:00Z'),
      purchaseDate: new Date('2026-11-01T00:00:00Z'),
      isQuarantined: false,
    },
    {
      id: 'quarantined',
      remainingQty: 50,
      expiryDate: new Date('2026-12-10T00:00:00Z'),
      purchaseDate: new Date('2026-11-01T00:00:00Z'),
      isQuarantined: true,
    },
    {
      id: 'later-expiry',
      remainingQty: 10,
      expiryDate: new Date('2027-02-01T00:00:00Z'),
      purchaseDate: new Date('2026-11-05T00:00:00Z'),
      isQuarantined: false,
    },
    {
      id: 'soonest-expiry',
      remainingQty: 4,
      expiryDate: new Date('2026-12-20T00:00:00Z'),
      purchaseDate: new Date('2026-11-10T00:00:00Z'),
      isQuarantined: false,
    },
  ];

  const allocs = allocateFefoBatches(batches, 7, now);
  assert.deepEqual(allocs, [
    { batchId: 'soonest-expiry', deductQty: 4, remainingAfter: 0 },
    { batchId: 'later-expiry', deductQty: 3, remainingAfter: 7 },
  ]);
  assert.throws(() => allocateFefoBatches(batches, 20, now), /Insufficient non-expired/);
});
