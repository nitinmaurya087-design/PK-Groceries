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

export type DeliveryPricingSettings = {
  deliveryEnabled: boolean;
  serviceablePincodes: readonly string[];
  deliveryChargePaise: number;
  minimumOrderPaise: number;
  freeDeliveryAbovePaise: number | null;
};

/** Validate delivery pincode, minimum order, and free-delivery threshold. */
export function evaluateDeliveryPricing(
  subtotalPaise: number,
  postalCode: string,
  settings: DeliveryPricingSettings,
): number {
  if (!settings.deliveryEnabled || settings.serviceablePincodes.length === 0) {
    throw new Error('Delivery checkout is not configured yet.');
  }
  if (!settings.serviceablePincodes.includes(postalCode)) {
    throw new Error('The selected pincode is not currently serviceable.');
  }
  if (!Number.isSafeInteger(settings.deliveryChargePaise) || settings.deliveryChargePaise < 0) {
    throw new Error('Store delivery settings are invalid.');
  }
  if (subtotalPaise < settings.minimumOrderPaise) {
    throw new Error('Your order is below the store minimum for delivery.');
  }
  if (
    settings.freeDeliveryAbovePaise !== null &&
    subtotalPaise >= settings.freeDeliveryAbovePaise
  ) {
    return 0;
  }
  return settings.deliveryChargePaise;
}
