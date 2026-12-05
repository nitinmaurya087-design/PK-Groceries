import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateSubtotalPaise } from './order-pricing';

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
