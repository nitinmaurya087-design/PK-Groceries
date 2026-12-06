'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { adminRequest } from '@/lib/api';
type Product = {
  id: string;
  name: string;
  sku: string;
  pricePaise: number;
  stockQty: number;
  isDemo: boolean;
  isActive: boolean;
};
type Sale = { orderNumber: string; totalPaise: number };
export default function PosPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  const [sale, setSale] = useState<Sale | null>(null);
  const [busy, setBusy] = useState(false);
  const requestKey = useRef<{ fingerprint: string; key: string } | null>(null);
  async function load() {
    setProducts(await adminRequest<Product[]>('/v1/admin/products'));
  }
  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Products could not load.'));
  }, []);
  const available = products.filter((p) => p.isActive && !p.isDemo && p.stockQty > 0);
  const lines = available.filter((p) => (quantities[p.id] ?? 0) > 0);
  const total = lines.reduce((sum, p) => sum + p.pricePaise * (quantities[p.id] ?? 0), 0);
  async function recordSale() {
    const payload = {
      items: lines.map((p) => ({ productId: p.id, quantity: quantities[p.id] })),
    };
    const fingerprint = JSON.stringify(payload);
    if (requestKey.current?.fingerprint !== fingerprint) {
      requestKey.current = { fingerprint, key: crypto.randomUUID() };
    }
    setBusy(true);
    setError('');
    setSale(null);
    try {
      const result = await adminRequest<Sale>('/v1/admin/pos/sales', {
        method: 'POST',
        headers: { 'Idempotency-Key': requestKey.current.key },
        body: JSON.stringify(payload),
      });
      setSale(result);
      setQuantities({});
      requestKey.current = null;
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cash sale could not be recorded.');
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
          <Link href="/orders">Orders</Link>
          <Link className="active" href="/pos">
            Point of sale
          </Link>
          <Link href="/reports">Sales reports</Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Point of sale</h1>
          <span className="tag">Cash counter</span>
        </header>
        <section className="panel">
          <p className="hint">
            Choose a verified store listing and quantity. The server reloads current prices and
            atomically deducts inventory when you record the cash sale. Demo items and zero-stock
            items cannot be sold.
          </p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {sale && (
            <p role="status" className="pos-success">
              Cash sale recorded: {sale.orderNumber} · ₹{(sale.totalPaise / 100).toFixed(2)}
            </p>
          )}
          {available.length === 0 && !error ? (
            <p>No verified, in-stock products are ready for POS sale.</p>
          ) : (
            available.map((p) => (
              <article className="admin-product" key={p.id}>
                <div>
                  <strong>{p.name}</strong>
                  <small>
                    {p.sku} · ₹{(p.pricePaise / 100).toFixed(2)} · {p.stockQty} in stock
                  </small>
                </div>
                <div className="quantity-stepper">
                  <button
                    disabled={busy || !quantities[p.id]}
                    onClick={() =>
                      setQuantities({
                        ...quantities,
                        [p.id]: Math.max(0, (quantities[p.id] ?? 0) - 1),
                      })
                    }
                  >
                    −
                  </button>
                  <strong>{quantities[p.id] ?? 0}</strong>
                  <button
                    disabled={busy || (quantities[p.id] ?? 0) >= p.stockQty}
                    onClick={() =>
                      setQuantities({ ...quantities, [p.id]: (quantities[p.id] ?? 0) + 1 })
                    }
                  >
                    +
                  </button>
                </div>
              </article>
            ))
          )}
          {lines.length > 0 && (
            <div className="pos-summary">
              <strong>Cash due at counter: ₹{(total / 100).toFixed(2)}</strong>
              <button disabled={busy} onClick={recordSale}>
                {busy ? 'Recording…' : 'Record cash sale'}
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
