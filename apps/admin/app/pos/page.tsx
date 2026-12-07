'use client';
import { useEffect, useRef, useState } from 'react';
import { adminRequest } from '@/lib/api';
import { AdminShell } from '@/components/AdminShell';

type ProductVariant = {
  id: string;
  name: string;
  sku: string;
  pricePaise: number;
  stockQty: number;
  isActive: boolean;
};

type Product = {
  id: string;
  name: string;
  sku: string;
  pricePaise: number;
  stockQty: number;
  isDemo: boolean;
  isActive: boolean;
  variants?: ProductVariant[];
};

type PosLineOption = {
  key: string;
  productId: string;
  variantId: string | null;
  label: string;
  sku: string;
  pricePaise: number;
  stockQty: number;
};

type Sale = { id: string; orderNumber: string; totalPaise: number; paymentMethod?: string };

type Receipt = {
  storeName: string;
  storeLocation: string;
  orderNumber: string;
  createdAt: string;
  cashierName: string;
  paymentMethod: string;
  paymentStatus: string;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  items: Array<{
    id: string;
    productName: string;
    variantName?: string | null;
    sku: string;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
};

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
  const [receipt, setReceipt] = useState<Receipt | null>(null);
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

  const lineOptions: PosLineOption[] = [];
  for (const p of products) {
    if (!p.isActive || p.isDemo) continue;
    const activeVariants = (p.variants ?? []).filter((v) => v.isActive && v.stockQty > 0);
    if (activeVariants.length > 0) {
      for (const v of activeVariants) {
        lineOptions.push({
          key: `${p.id}::${v.id}`,
          productId: p.id,
          variantId: v.id,
          label: `${p.name} — ${v.name}`,
          sku: v.sku,
          pricePaise: v.pricePaise,
          stockQty: v.stockQty,
        });
      }
    } else if (p.stockQty > 0) {
      lineOptions.push({
        key: p.id,
        productId: p.id,
        variantId: null,
        label: p.name,
        sku: p.sku,
        pricePaise: p.pricePaise,
        stockQty: p.stockQty,
      });
    }
  }

  const q = searchQuery.trim().toLowerCase();
  const filteredAvailable = q
    ? lineOptions.filter(
        (opt) => opt.label.toLowerCase().includes(q) || opt.sku.toLowerCase().includes(q),
      )
    : lineOptions;

  const lines = lineOptions.filter((opt) => (quantities[opt.key] ?? 0) > 0);
  const total = lines.reduce((sum, opt) => sum + opt.pricePaise * (quantities[opt.key] ?? 0), 0);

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
      items: lines.map((opt) => ({
        productId: opt.productId,
        ...(opt.variantId ? { variantId: opt.variantId } : {}),
        quantity: quantities[opt.key],
      })),
      paymentMethod,
    };
    const fingerprint = JSON.stringify(payload);
    if (requestKey.current?.fingerprint !== fingerprint) {
      requestKey.current = { fingerprint, key: crypto.randomUUID() };
    }
    setBusy(true);
    setError('');
    setSale(null);
    setReceipt(null);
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
      const receiptData = await adminRequest<Receipt>(
        `/v1/admin/pos/sales/${result.id}/receipt`,
      ).catch(() => null);
      if (receiptData) setReceipt(receiptData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cash sale could not be recorded.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell
      active="/pos"
      title="Point of sale"
      subtitle="Fast counter billing with variant selection, shift drawer tracking, and printable receipts"
      breadcrumbs={[{ label: 'Point of sale' }]}
      actions={<span className="tag">Cash &amp; UPI counter</span>}
    >
      <section className="panel">
        <h2>Shift &amp; cash drawer</h2>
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
          Choose a verified store listing (or variant) and quantity. The server reloads current
          prices and atomically deducts inventory when you record the sale. Demo items and
          zero-stock items cannot be sold.
        </p>
        <div className="stock-form">
          <input
            aria-label="Search POS products or barcode SKU"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key !== 'Enter' || !searchQuery.trim()) return;
              e.preventDefault();
              try {
                const match = await adminRequest<{
                  productId: string;
                  variantId: string | null;
                  name: string;
                  stockQty: number;
                }>(`/v1/admin/pos/lookup?code=${encodeURIComponent(searchQuery.trim())}`);
                const key = match.variantId
                  ? `${match.productId}:${match.variantId}`
                  : match.productId;
                const current = quantities[key] ?? 0;
                if (current + 1 > match.stockQty) {
                  setError(`Only ${match.stockQty} in stock for ${match.name}.`);
                  return;
                }
                setQuantities((prev) => ({ ...prev, [key]: current + 1 }));
                setSearchQuery('');
                setError('');
              } catch {
                /* keep search filter active if not an exact SKU/barcode */
              }
            }}
            placeholder="Scan barcode / enter SKU + Enter, or search…"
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
        {receipt && (
          <div className="panel" style={{ marginTop: 12 }}>
            <div className="order-head">
              <div>
                <strong>{receipt.storeName}</strong>
                <small>
                  {receipt.storeLocation} · Receipt #{receipt.orderNumber}
                </small>
              </div>
              <button type="button" className="secondary" onClick={() => window.print()}>
                Print receipt
              </button>
            </div>
            <p>
              Cashier: {receipt.cashierName} · {new Date(receipt.createdAt).toLocaleString('en-IN')}{' '}
              · {receipt.paymentMethod.replaceAll('_', ' ')} ({receipt.paymentStatus})
            </p>
            <ul>
              {receipt.items.map((item) => (
                <li key={item.id}>
                  {item.productName}
                  {item.variantName ? ` (${item.variantName})` : ''} × {item.quantity} — ₹
                  {(item.lineTotalPaise / 100).toFixed(2)}
                </li>
              ))}
            </ul>
            <p>
              <strong>Total paid: ₹{(receipt.totalPaise / 100).toFixed(2)}</strong>
            </p>
          </div>
        )}
        {filteredAvailable.length === 0 && !error ? (
          <p>No verified, in-stock products match your search.</p>
        ) : (
          filteredAvailable.map((opt) => (
            <article className="admin-product" key={opt.key}>
              <div>
                <strong>{opt.label}</strong>
                <small>
                  {opt.sku} · ₹{(opt.pricePaise / 100).toFixed(2)} · {opt.stockQty} in stock
                </small>
              </div>
              <div className="quantity-stepper">
                <button
                  disabled={busy || !quantities[opt.key]}
                  onClick={() =>
                    setQuantities({
                      ...quantities,
                      [opt.key]: Math.max(0, (quantities[opt.key] ?? 0) - 1),
                    })
                  }
                >
                  −
                </button>
                <strong>{quantities[opt.key] ?? 0}</strong>
                <button
                  disabled={busy || (quantities[opt.key] ?? 0) >= opt.stockQty}
                  onClick={() =>
                    setQuantities({ ...quantities, [opt.key]: (quantities[opt.key] ?? 0) + 1 })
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
            <strong>Total due at counter: ₹{(total / 100).toFixed(2)}</strong>
            <button disabled={busy} onClick={() => void recordSale()}>
              {busy ? 'Recording…' : 'Record sale'}
            </button>
          </div>
        )}
      </section>
    </AdminShell>
  );
}
