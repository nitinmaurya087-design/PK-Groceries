import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateSubtotalPaise, evaluateDeliveryPricing } from './order-pricing';

describe('server-side order pricing', () => {
  it('recalculates line totals using integer paise', () => {
    assert.equal(
      calculateSubtotalPaise([
        { pricePaise: 1250, quantity: 2 },
        { pricePaise: 99, quantity: 1 },
      ]),
      2599,
    );
  });
  it('rejects empty carts and invalid quantities', () => {
    assert.throws(() => calculateSubtotalPaise([]), /empty cart/);
    assert.throws(
      () => calculateSubtotalPaise([{ pricePaise: 100, quantity: 0 }]),
      /positive whole number/,
    );
  });
  it('rejects unsafe totals', () => {
    assert.throws(
      () => calculateSubtotalPaise([{ pricePaise: Number.MAX_SAFE_INTEGER, quantity: 2 }]),
      /supported amount/,
    );
  });
});

describe('delivery pincode and fee pricing', () => {
  const baseSettings = {
    deliveryEnabled: true,
    serviceablePincodes: ['227813'],
    deliveryChargePaise: 3000,
    minimumOrderPaise: 10000,
    freeDeliveryAbovePaise: 50000,
  };

  it('rejects when delivery is disabled or pincode is out of service area', () => {
    assert.throws(
      () => evaluateDeliveryPricing(20000, '227813', { ...baseSettings, deliveryEnabled: false }),
      /not configured/,
    );
    assert.throws(
      () => evaluateDeliveryPricing(20000, '110001', baseSettings),
      /not currently serviceable/,
    );
  });

  it('rejects orders below minimumOrderPaise and waives fee at freeDeliveryAbovePaise', () => {
    assert.throws(
      () => evaluateDeliveryPricing(9900, '227813', baseSettings),
      /below the store minimum/,
    );
    assert.equal(evaluateDeliveryPricing(20000, '227813', baseSettings), 3000);
    assert.equal(evaluateDeliveryPricing(50000, '227813', baseSettings), 0);
  });
});
