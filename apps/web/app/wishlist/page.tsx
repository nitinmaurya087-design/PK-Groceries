'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest, customerSession } from '@/lib/api';

type WishlistEntry = {
  id: string;
  product: {
    id: string;
    name: string;
    slug: string;
    pricePaise: number;
    unitLabel: string;
    stockQty: number;
    isDemo: boolean;
  };
};

export default function WishlistPage() {
  const [items, setItems] = useState<WishlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    const ok = await customerSession();
    setSignedIn(ok);
    if (!ok) return;
    setItems(await apiRequest<WishlistEntry[]>('/v1/wishlist', {}, true));
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : 'Wishlist could not load.'))
      .finally(() => setLoading(false));
  }, []);

  async function remove(productId: string) {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/v1/wishlist/${productId}`, { method: 'DELETE' }, true);
      setItems((curr) => curr.filter((i) => i.product.id !== productId));
      setNotice('Removed from wishlist.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove item.');
    }
  }

  async function addToCart(productId: string) {
    setError('');
    setNotice('');
    try {
      await apiRequest(
        '/v1/cart/items',
        { method: 'POST', body: JSON.stringify({ productId, quantity: 1 }) },
        true,
      );
      setNotice('Added to cart.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add to cart.');
    }
  }

  return (
    <main className="wrap section">
      <Link href="/">← PK Groceries</Link>
      <h1 style={{ marginTop: 20 }}>Wishlist</h1>
      {error && (
        <p role="alert" className="apierror">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {loading ? (
        <p>Loading wishlist…</p>
      ) : !signedIn ? (
        <p>
          <Link href="/login">Sign in</Link> to view your saved wishlist items.
        </p>
      ) : items.length === 0 ? (
        <p>Your wishlist is empty.</p>
      ) : (
        <div className="products">
          {items.map((entry) => (
            <article className="product" key={entry.id}>
              <h3>
                <Link href={`/products/${entry.product.slug}`}>{entry.product.name}</Link>
              </h3>
              <small>
                {entry.product.unitLabel} · ₹{(entry.product.pricePaise / 100).toFixed(2)}
              </small>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button
                  type="button"
                  disabled={entry.product.isDemo || entry.product.stockQty < 1}
                  onClick={() => addToCart(entry.product.id)}
                >
                  Add to cart
                </button>
                <button type="button" onClick={() => remove(entry.product.id)}>
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
