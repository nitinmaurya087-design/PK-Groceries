export type PricedQuantity = { pricePaise: number; quantity: number };

/** Recalculate a cart subtotal from database prices; client totals are never accepted. */
export function calculateSubtotalPaise(items: readonly PricedQuantity[]): number {
  if (items.length === 0) throw new Error('Cannot price an empty cart.');
  return items.reduce((total, item) => {
    if (!Number.isSafeInteger(item.pricePaise) || item.pricePaise < 0)
      throw new Error('Product price must be a valid amount in paise.');
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1)
      throw new Error('Quantity must be a positive whole number.');
    const next = total + item.pricePaise * item.quantity;
    if (!Number.isSafeInteger(next)) throw new Error('Cart total exceeds the supported amount.');
    return next;
  }, 0);
}
