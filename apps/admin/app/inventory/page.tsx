'use client';
import { FormEvent, useEffect, useState } from 'react';
import { adminRequest } from '@/lib/api';
import { AdminShell } from '@/components/AdminShell';

type ProductVariant = {
  id: string;
  name: string;
  sku: string;
  stockQty: number;
  isActive: boolean;
};

type Product = {
  id: string;
  name: string;
  sku: string;
  stockQty: number;
  lowStockAt: number;
  isActive: boolean;
  isDemo: boolean;
  variants?: ProductVariant[];
};

type StockMovement = {
  id: string;
  quantity: number;
  reason: string;
  createdAt: string;
  product: { id: string; name: string; sku: string };
};

type ValuationReport = {
  totalValuedPaise: number;
  valuedProductCount: number;
  unvaluedProductCount: number;
};

type BatchRow = {
  id: string;
  batchNumber: string;
  remainingQty: number;
  receivedQty: number;
  expiryDate: string | null;
  isQuarantined: boolean;
  product: { id: string; name: string; sku: string };
};

type StockAlerts = {
  outOfStock: Array<{ id: string; name: string; sku: string; stockQty: number }>;
  lowStock: Array<{ id: string; name: string; sku: string; stockQty: number; lowStockAt: number }>;
  expiredBatches: BatchRow[];
  nearExpiryBatches: BatchRow[];
};

export default function InventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [valuation, setValuation] = useState<ValuationReport | null>(null);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [alerts, setAlerts] = useState<StockAlerts | null>(null);
  const [batchProductId, setBatchProductId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [batchQty, setBatchQty] = useState('1');
  const [batchExpiry, setBatchExpiry] = useState('');
  const [filter, setFilter] = useState<'LOW_OR_OUT' | 'OUT' | 'ALL'>('LOW_OR_OUT');
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [delta, setDelta] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');

  async function load() {
    const [allProducts, movementRows, valuationReport, batchRows, alertData] = await Promise.all([
      adminRequest<Product[]>('/v1/admin/products'),
      adminRequest<StockMovement[]>('/v1/admin/inventory/movements'),
      adminRequest<ValuationReport>('/v1/admin/inventory/valuation'),
      adminRequest<BatchRow[]>('/v1/admin/inventory/batches'),
      adminRequest<StockAlerts>('/v1/admin/inventory/alerts'),
    ]);
    const active = allProducts.filter((p) => p.isActive && !p.isDemo);
    setProducts(active);
    if (active[0] && !batchProductId) setBatchProductId(active[0].id);
    setMovements(movementRows.slice(0, 25));
    setValuation(valuationReport);
    setBatches(batchRows);
    setAlerts(alertData);
  }

  async function addBatch(e: FormEvent) {
    e.preventDefault();
    if (!batchProductId || !batchNumber.trim()) return;
    setError('');
    setMessage('');
    try {
      await adminRequest('/v1/admin/inventory/batches', {
        method: 'POST',
        body: JSON.stringify({
          productId: batchProductId,
          batchNumber: batchNumber.trim(),
          receivedQty: Math.max(1, Number(batchQty || 1)),
          expiryDate: batchExpiry ? new Date(batchExpiry).toISOString() : null,
        }),
      });
      setBatchNumber('');
      setBatchQty('1');
      setBatchExpiry('');
      setMessage('Inventory batch recorded.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch could not be recorded.');
    }
  }

  async function toggleQuarantine(batchId: string, isQuarantined: boolean) {
    await adminRequest(`/v1/admin/inventory/batches/${batchId}/quarantine`, {
      method: 'PATCH',
      body: JSON.stringify({ isQuarantined }),
    });
    await load();
  }

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Inventory could not load.'));
  }, []);

  async function adjust(
    event: FormEvent<HTMLFormElement>,
    productId: string,
    label: string,
    variantId?: string,
  ) {
    event.preventDefault();
    const key = variantId ?? productId;
    setBusy(key);
    setError('');
    setMessage('');
    try {
      await adminRequest(`/v1/admin/inventory/${productId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          delta: Number(delta[key]),
          reason: reason[key],
          ...(variantId ? { variantId } : {}),
        }),
      });
      await load();
      setMessage(`${label} stock adjustment saved.`);
      setDelta((curr) => ({ ...curr, [key]: '' }));
      setReason((curr) => ({ ...curr, [key]: '' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Stock adjustment failed.');
    } finally {
      setBusy('');
    }
  }

  const q = searchQuery.trim().toLowerCase();
  const visible = products.filter((item) => {
    if (filter === 'OUT' && item.stockQty > 0) return false;
    if (filter === 'LOW_OR_OUT' && item.stockQty > item.lowStockAt) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      (item.variants ?? []).some(
        (v) => v.name.toLowerCase().includes(q) || v.sku.toLowerCase().includes(q),
      )
    );
  });

  const outCount = products.filter((p) => p.stockQty <= 0).length;
  const lowCount = products.filter((p) => p.stockQty > 0 && p.stockQty <= p.lowStockAt).length;

  return (
    <AdminShell
      active="/inventory"
      title="Inventory"
      subtitle="Live stock levels, variant adjustments, valuation, and movement audit trail"
      breadcrumbs={[{ label: 'Inventory' }]}
      actions={
        <span className="tag">
          {outCount} out of stock · {lowCount} low stock
        </span>
      }
    >
      <section className="panel">
        <p className="hint">
          Stock adjustments are transactional and recorded with a reason. Positive values add stock;
          negative values remove stock (cannot go below zero).
        </p>
        <div className="stock-form">
          <input
            aria-label="Search inventory products"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search product or SKU…"
          />
          <select
            aria-label="Inventory filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value as 'LOW_OR_OUT' | 'OUT' | 'ALL')}
          >
            <option value="LOW_OR_OUT">Low &amp; out of stock</option>
            <option value="OUT">Out of stock only</option>
            <option value="ALL">All active store products</option>
          </select>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {message && <p role="status">{message}</p>}
        {visible.length === 0 && !error ? (
          <p>No store products match the current inventory filter.</p>
        ) : (
          visible.map((item) => (
            <article className="admin-product" key={item.id}>
              <div>
                <strong>
                  {item.name}{' '}
                  {item.stockQty <= 0 ? (
                    <span className="tag">Out of stock</span>
                  ) : item.stockQty <= item.lowStockAt ? (
                    <span className="tag">Low stock</span>
                  ) : null}
                </strong>
                <small>
                  {item.sku} · {item.stockQty} on hand · alert at {item.lowStockAt}
                </small>
                {(item.variants ?? [])
                  .filter((v) => v.isActive)
                  .map((v) => (
                    <div key={v.id} style={{ marginTop: 8 }}>
                      <small>
                        Variant: <strong>{v.name}</strong> ({v.sku}) · {v.stockQty} on hand{' '}
                        {v.stockQty <= 0 ? '· Out of stock' : ''}
                      </small>
                      <form
                        className="stock-form"
                        onSubmit={(e) => void adjust(e, item.id, `${item.name} (${v.name})`, v.id)}
                      >
                        <input
                          aria-label={`Stock change for ${v.sku}`}
                          type="number"
                          required
                          value={delta[v.id] ?? ''}
                          onChange={(e) => setDelta({ ...delta, [v.id]: e.target.value })}
                          placeholder="+ / − qty"
                        />
                        <input
                          aria-label={`Adjustment reason for ${v.sku}`}
                          required
                          minLength={3}
                          value={reason[v.id] ?? ''}
                          onChange={(e) => setReason({ ...reason, [v.id]: e.target.value })}
                          placeholder="Reason"
                        />
                        <button disabled={busy === v.id || !Number(delta[v.id])}>
                          {busy === v.id ? 'Saving…' : 'Adjust variant'}
                        </button>
                      </form>
                    </div>
                  ))}
              </div>
              <form className="stock-form" onSubmit={(e) => void adjust(e, item.id, item.name)}>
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
      <section className="panel">
        <h2>Inventory valuation (at recorded purchase cost)</h2>
        {valuation ? (
          <p>
            Total valued stock: <strong>₹{(valuation.totalValuedPaise / 100).toFixed(2)}</strong> ·{' '}
            {valuation.valuedProductCount} products with recorded cost ·{' '}
            {valuation.unvaluedProductCount} products without purchase cost
          </p>
        ) : (
          <p>Loading valuation…</p>
        )}
      </section>
      <section className="panel">
        <h2>Recent stock movements</h2>
        {movements.length === 0 ? (
          <p>No stock movements recorded yet.</p>
        ) : (
          movements.map((m) => (
            <article className="admin-product" key={m.id}>
              <div>
                <strong>
                  {m.product.name} ({m.product.sku}) ·{' '}
                  {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                </strong>
                <small>
                  {m.reason} · {new Date(m.createdAt).toLocaleString()}
                </small>
              </div>
            </article>
          ))
        )}
      </section>
      <section className="panel">
        <h2>Batch &amp; expiry tracking (FEFO)</h2>
        {alerts && (
          <p className="hint">
            Alerts: {alerts.outOfStock.length} out of stock · {alerts.lowStock.length} low stock ·{' '}
            {alerts.nearExpiryBatches.length} near expiry (30d) · {alerts.expiredBatches.length}{' '}
            expired
          </p>
        )}
        <form onSubmit={addBatch} className="stock-form" style={{ marginTop: 12 }}>
          <select
            aria-label="Batch product"
            value={batchProductId}
            onChange={(e) => setBatchProductId(e.target.value)}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
          <input
            aria-label="Batch number"
            value={batchNumber}
            onChange={(e) => setBatchNumber(e.target.value)}
            placeholder="Batch # (e.g. B-2026-12)"
          />
          <input
            aria-label="Batch quantity"
            type="number"
            min="1"
            value={batchQty}
            onChange={(e) => setBatchQty(e.target.value)}
            placeholder="Qty"
            style={{ width: 90 }}
          />
          <input
            aria-label="Expiry date"
            type="date"
            value={batchExpiry}
            onChange={(e) => setBatchExpiry(e.target.value)}
          />
          <button type="submit">Add batch</button>
        </form>
        {batches.length === 0 ? (
          <p className="hint">No inventory batches recorded yet.</p>
        ) : (
          batches.map((b) => (
            <article className="admin-product" key={b.id}>
              <div>
                <strong>
                  {b.product.name} · Batch {b.batchNumber}{' '}
                  {b.isQuarantined ? <span className="tag">Quarantined</span> : null}
                </strong>
                <small>
                  Remaining: {b.remainingQty}/{b.receivedQty} · Expiry:{' '}
                  {b.expiryDate ? new Date(b.expiryDate).toLocaleDateString('en-IN') : 'None'}
                </small>
              </div>
              <button type="button" onClick={() => void toggleQuarantine(b.id, !b.isQuarantined)}>
                {b.isQuarantined ? 'Unquarantine' : 'Quarantine'}
              </button>
            </article>
          ))
        )}
      </section>
    </AdminShell>
  );
}
