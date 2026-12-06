'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest } from '@/lib/api';

type Coupon = {
  id: string;
  code: string;
  description: string | null;
  discountType: 'PERCENT' | 'FLAT_PAISE';
  discountValue: number;
  minOrderPaise: number;
  isActive: boolean;
  usedCount: number;
};

export default function CouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT_PAISE'>('PERCENT');
  const [discountValue, setDiscountValue] = useState('');
  const [minOrderPaise, setMinOrderPaise] = useState('0');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setCoupons(await adminRequest<Coupon[]>('/v1/admin/coupons'));
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : 'Coupons could not load.'))
      .finally(() => setLoading(false));
  }, []);

  async function createCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest('/v1/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code,
          discountType,
          discountValue: Number(discountValue),
          minOrderPaise: Number(minOrderPaise || 0),
          description: description || null,
        }),
      });
      setCode('');
      setDiscountValue('');
      setDescription('');
      await load();
      setNotice('Coupon created.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Coupon could not be created.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(coupon: Coupon) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest(`/v1/admin/coupons/${coupon.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !coupon.isActive }),
      });
      await load();
      setNotice(coupon.isActive ? 'Coupon deactivated.' : 'Coupon activated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Coupon update failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <span className="mark">PK</span> PK Groceries
        </div>
        <nav>
          <Link href="/dashboard">Overview</Link>
          <Link href="/products">Products & categories</Link>
          <Link href="/inventory">Inventory</Link>
          <Link href="/purchases">Suppliers & purchases</Link>
          <Link href="/orders">Orders</Link>
          <Link href="/pos">Point of sale</Link>
          <Link href="/reports">Sales reports</Link>
          <Link href="/crm">CRM & loyalty</Link>
          <Link className="active" href="/coupons">
            Coupons
          </Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Coupons & offers</h1>
          <span className="tag">Promotions</span>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        <section className="panel">
          <h2>Create coupon</h2>
          <form className="stock-form" onSubmit={createCoupon}>
            <input
              aria-label="Coupon code"
              required
              minLength={3}
              maxLength={32}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code (e.g. SAVE10)"
            />
            <select
              aria-label="Discount type"
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FLAT_PAISE')}
            >
              <option value="PERCENT">Percent (%)</option>
              <option value="FLAT_PAISE">Flat (paise)</option>
            </select>
            <input
              aria-label="Discount value"
              type="number"
              min="1"
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              placeholder="Value"
            />
            <input
              aria-label="Minimum order in paise"
              type="number"
              min="0"
              value={minOrderPaise}
              onChange={(e) => setMinOrderPaise(e.target.value)}
              placeholder="Min order (paise)"
            />
            <input
              aria-label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
            />
            <button disabled={busy}>Create coupon</button>
          </form>
        </section>
        <section className="panel">
          <h2>Existing coupons</h2>
          {loading ? (
            <p>Loading coupons…</p>
          ) : coupons.length === 0 ? (
            <p>No coupons configured.</p>
          ) : (
            coupons.map((c) => (
              <article className="admin-product" key={c.id}>
                <div>
                  <strong>
                    {c.code} · {c.isActive ? 'Active' : 'Inactive'}
                  </strong>
                  <small>
                    {c.discountType === 'PERCENT'
                      ? `${c.discountValue}% off`
                      : `₹${(c.discountValue / 100).toFixed(2)} off`}{' '}
                    · Min order ₹{(c.minOrderPaise / 100).toFixed(2)} · Used {c.usedCount} times
                    {c.description ? ` · ${c.description}` : ''}
                  </small>
                </div>
                <button type="button" disabled={busy} onClick={() => toggleActive(c)}>
                  {c.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </article>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
