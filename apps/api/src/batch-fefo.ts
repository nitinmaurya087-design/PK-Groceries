export type FefoBatchCandidate = {
  id: string;
  remainingQty: number;
  expiryDate: Date | null;
  purchaseDate: Date;
  isQuarantined: boolean;
};

export type FefoAllocation = {
  batchId: string;
  deductQty: number;
  remainingAfter: number;
};

/** Select non-quarantined, non-expired batches in First-Expired-First-Out (FEFO) order. */
export function allocateFefoBatches(
  batches: readonly FefoBatchCandidate[],
  requestedQty: number,
  now: Date = new Date(),
): FefoAllocation[] {
  if (!Number.isSafeInteger(requestedQty) || requestedQty < 1) {
    throw new Error('Requested quantity must be a positive whole number.');
  }
  const eligible = batches
    .filter(
      (b) =>
        !b.isQuarantined &&
        b.remainingQty > 0 &&
        (b.expiryDate === null || b.expiryDate.getTime() > now.getTime()),
    )
    .sort((a, b) => {
      if (a.expiryDate && b.expiryDate) {
        return a.expiryDate.getTime() - b.expiryDate.getTime();
      }
      if (a.expiryDate) return -1;
      if (b.expiryDate) return 1;
      return a.purchaseDate.getTime() - b.purchaseDate.getTime();
    });

  let remainingToAllocate = requestedQty;
  const allocations: FefoAllocation[] = [];
  for (const batch of eligible) {
    if (remainingToAllocate === 0) break;
    const take = Math.min(batch.remainingQty, remainingToAllocate);
    allocations.push({
      batchId: batch.id,
      deductQty: take,
      remainingAfter: batch.remainingQty - take,
    });
    remainingToAllocate -= take;
  }
  if (remainingToAllocate > 0) {
    throw new Error('Insufficient non-expired batch stock for FEFO allocation.');
  }
  return allocations;
}
