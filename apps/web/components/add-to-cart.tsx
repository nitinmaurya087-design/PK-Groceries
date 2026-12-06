'use client';
import { useEffect, useState } from 'react';
import { customerSession } from '@/lib/api';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';

type Variant = {
  id: string;
  name: string;
  sku: string;
  pricePaise: number;
  stockQty: number;
};

export function AddToCart({
  productId,
  stockQty,
  isDemo,
  variants = [],
}: {
  productId: string;
  stockQty: number;
  isDemo: boolean;
  variants?: Variant[];
}) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>(variants[0]?.id ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  useEffect(() => {
    void customerSession().then(setAuthenticated);
  }, []);

  const activeVariant = variants.find((v) => v.id === selectedVariantId) ?? null;
  const effectiveStock = activeVariant ? activeVariant.stockQty : stockQty;

  async function add() {
    setMessage('');
    setBusy(true);
    try {
      await apiRequest(
        '/v1/cart/items',
        {
          method: 'POST',
          body: JSON.stringify({
            productId,
            ...(activeVariant ? { variantId: activeVariant.id } : {}),
            quantity: 1,
          }),
        },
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
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {variants.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {variants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedVariantId(v.id)}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: v.id === selectedVariantId ? '2px solid #18683c' : '1px solid #cbd5cb',
                background: v.id === selectedVariantId ? '#edf7f0' : 'white',
                cursor: 'pointer',
              }}
            >
              {v.name} · ₹{(v.pricePaise / 100).toFixed(2)}
            </button>
          ))}
        </div>
      )}
      {effectiveStock < 1 ? (
        <p className="apierror">Currently unavailable. The store has not confirmed stock.</p>
      ) : !authenticated ? (
        <Link className="cta" href="/login">
          Sign in to add
        </Link>
      ) : (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="cta" disabled={busy} onClick={add}>
            {busy ? 'Adding…' : 'Add to cart'}
          </button>
          <button type="button" disabled={busy} onClick={saveToWishlist}>
            Save to wishlist
          </button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
