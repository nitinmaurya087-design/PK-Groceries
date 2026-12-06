export type CachedCatalogue = {
  cachedAt: string;
  items: Array<{
    id: string;
    slug: string;
    name: string;
    unitLabel: string;
    pricePaise: number;
    stockQty: number;
    isDemo: boolean;
  }>;
};

export function createCatalogueCache(
  items: CachedCatalogue['items'],
  now: Date = new Date(),
): CachedCatalogue {
  return {
    cachedAt: now.toISOString(),
    items,
  };
}

export function canProceedToCheckout(
  isOffline: boolean,
  itemCount: number,
): {
  allowed: boolean;
  reason: string | null;
} {
  if (itemCount < 1) {
    return { allowed: false, reason: 'Your cart is empty.' };
  }
  if (isOffline) {
    return {
      allowed: false,
      reason: 'Offline mode: reconnect to verify live prices and stock before checkout.',
    };
  }
  return { allowed: true, reason: null };
}
