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
type Sale = { id?: string; orderNumber: string; totalPaise: number; paymentMethod?: string };
type Shift = {
  id: string;
  openingCashPaise: number;
  closingCashPaise: number | null;
  expectedCashPaise: number | null;
  variancePaise: number | null;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
};
export default function PosPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH_AT_POS' | 'UPI_MANUAL'>('CASH_AT_POS');
  const [shift, setShift] = useState<Shift | null>(null);
  const [openingCashPaise, setOpeningCashPaise] = useState('');
  const [closingCashPaise, setClosingCashPaise] = useState('');
  const [lastClosedShift, setLastClosedShift] = useState<Shift | null>(null);
  const [error, setError] = useState('');
  const [sale, setSale] = useState<Sale | null>(null);
  const [busy, setBusy] = useState(false);
  const requestKey = useRef<{ fingerprint: string; key: string } | null>(null);
  async function load() {
    const [productRows, currentShift] = await Promise.all([
      adminRequest<Product[]>('/v1/admin/products'),
      adminRequest<Shift | null>('/v1/admin/pos/shifts/current'),
    ]);
    setProducts(productRows);
    setShift(currentShift);
  }
  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Products could not load.'));
  }, []);
  const available = products.filter((p) => p.isActive && !p.isDemo && p.stockQty > 0);
  const filteredAvailable = searchQuery.trim()
    ? available.filter(
        (p) =>
          p.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          p.sku.toLowerCase().includes(searchQuery.trim().toLowerCase()),
      )
    : available;
  const lines = available.filter((p) => (quantities[p.id] ?? 0) > 0);
  const total = lines.reduce((sum, p) => sum + p.pricePaise * (quantities[p.id] ?? 0), 0);
  async function openShift() {
    setBusy(true);
    setError('');
    setLastClosedShift(null);
    try {
      const opened = await adminRequest<Shift>('/v1/admin/pos/shifts/open', {
        method: 'POST',
        body: JSON.stringify({ openingCashPaise: Number(openingCashPaise || 0) }),
      });
      setShift(opened);
      setOpeningCashPaise('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open shift.');
    } finally {
      setBusy(false);
    }
  }
  async function closeShift() {
    setBusy(true);
    setError('');
    try {
      const closed = await adminRequest<Shift>('/v1/admin/pos/shifts/close', {
        method: 'POST',
        body: JSON.stringify({ closingCashPaise: Number(closingCashPaise || 0) }),
      });
      setShift(null);
      setLastClosedShift(closed);
      setClosingCashPaise('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not close shift.');
    } finally {
      setBusy(false);
    }
  }
  async function recordSale() {
    const payload = {
      items: lines.map((p) => ({ productId: p.id, quantity: quantities[p.id] })),
      paymentMethod,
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
          <Link href="/purchases">Suppliers & purchases</Link>
          <Link href="/orders">Orders</Link>
          <Link className="active" href="/pos">
            Point of sale
          </Link>
          <Link href="/reports">Sales reports</Link>
          <Link href="/crm">CRM & loyalty</Link>
          <Link href="/coupons">Coupons</Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Point of sale</h1>
          <span className="tag">Cash & UPI counter</span>
        </header>
        <section className="panel">
          <h2>Shift & cash drawer</h2>
          {shift ? (
            <div className="stock-form">
              <span>
                Open shift since {new Date(shift.openedAt).toLocaleTimeString()} · Opening cash ₹
                {(shift.openingCashPaise / 100).toFixed(2)}
              </span>
              <input
                aria-label="Closing cash in paise"
                type="number"
                min="0"
                value={closingCashPaise}
                onChange={(e) => setClosingCashPaise(e.target.value)}
                placeholder="Closing cash (paise)"
              />
              <button type="button" disabled={busy || closingCashPaise === ''} onClick={closeShift}>
                Close shift
              </button>
            </div>
          ) : (
            <div className="stock-form">
              <input
                aria-label="Opening cash in paise"
                type="number"
                min="0"
                value={openingCashPaise}
                onChange={(e) => setOpeningCashPaise(e.target.value)}
                placeholder="Opening cash (paise)"
              />
              <button type="button" disabled={busy} onClick={openShift}>
                Open shift
              </button>
              {lastClosedShift && (
                <span>
                  Last shift closed · Expected ₹
                  {((lastClosedShift.expectedCashPaise ?? 0) / 100).toFixed(2)} · Variance ₹
                  {((lastClosedShift.variancePaise ?? 0) / 100).toFixed(2)}
                </span>
              )}
            </div>
          )}
        </section>
        <section className="panel">
          <p className="hint">
            Choose a verified store listing and quantity. The server reloads current prices and
            atomically deducts inventory when you record the sale. Demo items and zero-stock items
            cannot be sold.
          </p>
          <div className="stock-form">
            <input
              aria-label="Search POS products or barcode SKU"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search product name or SKU…"
            />
            <select
              aria-label="POS payment method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as 'CASH_AT_POS' | 'UPI_MANUAL')}
            >
              <option value="CASH_AT_POS">Cash at POS</option>
              <option value="UPI_MANUAL">UPI</option>
            </select>
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {sale && (
            <p role="status" className="pos-success">
              Sale recorded: {sale.orderNumber} · ₹{(sale.totalPaise / 100).toFixed(2)} (
              {sale.paymentMethod ?? paymentMethod})
            </p>
          )}
          {filteredAvailable.length === 0 && !error ? (
            <p>No verified, in-stock products match your search.</p>
          ) : (
            filteredAvailable.map((p) => (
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
