'use client';
import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest, adminToken } from '@/lib/api';
type Product = {
  id: string;
  name: string;
  sku: string;
  stockQty: number;
  lowStockAt: number;
  isDemo: boolean;
};
export default function InventoryPage() {
  const [items, setItems] = useState<Product[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [delta, setDelta] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  async function load() {
    setItems(await adminRequest<Product[]>('/v1/admin/inventory/low-stock'));
  }
  useEffect(() => {
    if (!adminToken()) {
      window.location.replace('/login');
      return;
    }
    load().catch((e) => setError(e instanceof Error ? e.message : 'Inventory could not load.'));
  }, []);
  async function adjust(event: FormEvent<HTMLFormElement>, item: Product) {
    event.preventDefault();
    setBusy(item.id);
    setError('');
    setMessage('');
    try {
      await adminRequest(`/v1/admin/inventory/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ delta: Number(delta[item.id]), reason: reason[item.id] }),
      });
      await load();
      setMessage(`${item.name} stock adjustment saved.`);
      setDelta({ ...delta, [item.id]: '' });
      setReason({ ...reason, [item.id]: '' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Stock adjustment failed.');
    } finally {
      setBusy('');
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
          <Link className="active" href="/inventory">
            Inventory
          </Link>
          <Link href="/orders">Orders</Link>
          <Link href="/pos">Point of sale</Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Inventory</h1>
          <span className="tag">Low-stock watchlist</span>
        </header>
        <section className="panel">
          <p className="hint">
            Stock adjustments are transactional and recorded with a reason. Positive values add
            stock; negative values remove stock.
          </p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {message && <p role="status">{message}</p>}
          {items.length === 0 && !error ? (
            <p>No products are currently below their threshold.</p>
          ) : (
            items.map((item) => (
              <article className="admin-product" key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {item.sku} · {item.stockQty} on hand · alert at {item.lowStockAt}
                    {item.isDemo ? ' · demo' : ''}
                  </small>
                </div>
                <form className="stock-form" onSubmit={(e) => adjust(e, item)}>
                  <input
                    aria-label="Stock change"
                    type="number"
                    required
                    value={delta[item.id] ?? ''}
                    onChange={(e) => setDelta({ ...delta, [item.id]: e.target.value })}
                    placeholder="+ / − quantity"
                  />
                  <input
                    aria-label="Adjustment reason"
                    required
                    minLength={3}
                    value={reason[item.id] ?? ''}
                    onChange={(e) => setReason({ ...reason, [item.id]: e.target.value })}
                    placeholder="Reason"
                  />
                  <button disabled={busy === item.id || !Number(delta[item.id])}>
                    {busy === item.id ? 'Saving…' : 'Adjust'}
                  </button>
                </form>
              </article>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
