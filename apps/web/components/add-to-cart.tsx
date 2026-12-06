'use client';
import { useEffect, useState } from 'react';
import { customerSession } from '@/lib/api';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
export function AddToCart({
  productId,
  stockQty,
  isDemo,
}: {
  productId: string;
  stockQty: number;
  isDemo: boolean;
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  useEffect(() => {
    void customerSession().then(setAuthenticated);
  }, []);
  async function add() {
    setMessage('');
    setBusy(true);
    try {
      await apiRequest(
        '/v1/cart/items',
        { method: 'POST', body: JSON.stringify({ productId, quantity: 1 }) },
        true,
      );
      setMessage('Added to your cart.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update your cart.');
    } finally {
      setBusy(false);
    }
  }
  async function saveToWishlist() {
    setMessage('');
    setBusy(true);
    try {
      await apiRequest(
        '/v1/wishlist',
        { method: 'POST', body: JSON.stringify({ productId }) },
        true,
      );
      setMessage('Saved to your wishlist.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update wishlist.');
    } finally {
      setBusy(false);
    }
  }
  if (isDemo)
    return (
      <p className="demo">
        Demo listing. The store must verify this product before it can be ordered.
      </p>
    );
  if (stockQty < 1)
    return <p className="apierror">Currently unavailable. The store has not confirmed stock.</p>;
  if (!authenticated)
    return (
      <Link className="cta" href="/login">
        Sign in to add
      </Link>
    );
  return (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
      <button className="cta" disabled={busy} onClick={add}>
        {busy ? 'Adding…' : 'Add to cart'}
      </button>
      <button type="button" disabled={busy} onClick={saveToWishlist}>
        Save to wishlist
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
