'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest, customerSession } from '@/lib/api';
type Cart = {
  items: Array<{
    id: string;
    quantity: number;
    productId: string;
    product: {
      name: string;
      slug: string;
      pricePaise: number;
      unitLabel: string;
      stockQty: number;
      isDemo: boolean;
    };
  }>;
};
export function CustomerCart() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void customerSession().then((signedIn) => {
      if (!signedIn) return;
      setAuthenticated(true);
      return apiRequest<Cart>('/v1/cart', {}, true)
        .then(setCart)
        .catch((e) => setMessage(e instanceof Error ? e.message : 'Cart is unavailable.'));
    });
  }, []);
  async function remove(productId: string) {
    setBusy(true);
    try {
      await apiRequest(
        '/v1/cart/items',
        { method: 'DELETE', body: JSON.stringify({ productId }) },
        true,
      );
      setCart((current) =>
        current
          ? { ...current, items: current.items.filter((item) => item.productId !== productId) }
          : current,
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not update cart.');
    } finally {
      setBusy(false);
    }
  }
  async function setQuantity(productId: string, quantity: number) {
    setBusy(true);
    setMessage('');
    try {
      await apiRequest(
        '/v1/cart/items',
        { method: 'PATCH', body: JSON.stringify({ productId, quantity }) },
        true,
      );
      const updated = await apiRequest<Cart>('/v1/cart', {}, true);
      setCart(updated);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Quantity could not be changed.');
    } finally {
      setBusy(false);
    }
  }
  if (!authenticated)
    return (
      <p>
        Please <Link href="/login">sign in</Link> to view your saved cart.
      </p>
    );
  if (message)
    return (
      <p className="apierror" role="alert">
        {message}
      </p>
    );
  if (!cart) return <p>Loading your cart…</p>;
  const total = cart.items.reduce((sum, item) => sum + item.product.pricePaise * item.quantity, 0);
  return (
    <>
      {cart.items.length === 0 ? (
        <div className="panel">
          <h2>Your cart is empty</h2>
          <p className="sub">Browse the catalogue to find your essentials.</p>
          <Link className="cta" href="/search">
            Browse products
          </Link>
        </div>
      ) : (
        <>
          <div className="panel">
            {cart.items.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 16,
                  borderBottom: '1px solid #eaede6',
                  padding: '14px 0',
                }}
              >
                <div>
                  <strong>
                    <Link href={`/products/${item.product.slug}`}>{item.product.name}</Link>
                  </strong>
                  <p className="sub">
                    {item.quantity} × ₹{(item.product.pricePaise / 100).toFixed(2)} ·{' '}
                    {item.product.unitLabel}
                  </p>
                  {item.product.stockQty < item.quantity && (
                    <p className="apierror">Stock changed. Reduce or remove this item.</p>
                  )}
                  {item.product.isDemo && (
                    <p className="demo">
                      Demo listing: remove this item before checkout; it cannot be sold until
                      verified.
                    </p>
                  )}
                </div>
                <button onClick={() => remove(item.productId)} disabled={busy}>
                  Remove
                </button>
                <div
                  aria-label={`Quantity controls for ${item.product.name}`}
                  style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <button
                    aria-label={`Decrease ${item.product.name}`}
                    disabled={busy}
                    onClick={() => setQuantity(item.productId, item.quantity - 1)}
                  >
                    −
                  </button>
                  <span>{item.quantity}</span>
                  <button
                    aria-label={`Increase ${item.product.name}`}
                    disabled={busy || item.quantity >= item.product.stockQty}
                    onClick={() => setQuantity(item.productId, item.quantity + 1)}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
            <p>
              Estimated subtotal <strong>₹{(total / 100).toFixed(2)}</strong>
            </p>
            <small>Final prices and stock are checked again by the server at checkout.</small>
            <p>
              {cart.items.some(
                (item) => item.product.isDemo || item.product.stockQty < item.quantity,
              ) ? (
                <span className="demo">Review unavailable items before checkout.</span>
              ) : (
                <Link className="cta" href="/checkout">
                  Continue to checkout
                </Link>
              )}
            </p>
          </div>
        </>
      )}
    </>
  );
}
