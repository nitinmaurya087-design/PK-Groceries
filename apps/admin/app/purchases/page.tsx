'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { adminRequest } from '@/lib/api';

type Supplier = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  isActive: boolean;
  _count?: { purchases: number };
};

type Product = {
  id: string;
  name: string;
  sku: string;
  isDemo: boolean;
  isActive: boolean;
};

type PurchaseLine = {
  id: string;
  productId: string;
  orderedQuantity: number;
  receivedQuantity: number;
  lastUnitCostPaise: number | null;
  product: { id: string; name: string; sku: string };
};

type PurchaseReceiptLine = {
  id: string;
  purchaseOrderLineId: string;
  productId: string;
  receivedQuantity: number;
  damagedQuantity: number;
  unitCostPaise: number;
  product?: { id: string; name: string; sku: string };
};

type PurchaseReceipt = {
  id: string;
  createdAt: string;
  receivedById?: string;
  lines: PurchaseReceiptLine[];
};

type Purchase = {
  id: string;
  reference: string;
  status: 'OPEN' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';
  notes: string | null;
  createdAt: string;
  supplier: { id: string; name: string; isActive?: boolean };
  lines: PurchaseLine[];
  receipts: PurchaseReceipt[];
};

type SupplierDetail = Supplier & {
  purchases: Purchase[];
};

type StockMovement = {
  id: string;
  quantity: number;
  reason: string;
  referenceId: string | null;
  createdAt: string;
  product: { id: string; name: string; sku: string };
};

type SupplierReport = {
  id: string;
  name: string;
  isActive: boolean;
  purchaseCount: number;
  totalReceivedPaise: number;
  totalReturnedPaise: number;
  totalPaidPaise: number;
  outstandingBalancePaise: number;
};

type DraftLine = {
  productId: string;
  orderedQuantity: string;
};

function formatInr(paise: number) {
  return `₹${(paise / 100).toFixed(2)}`;
}

export default function PurchasesPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierReports, setSupplierReports] = useState<SupplierReport[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);

  const [paymentSupplierId, setPaymentSupplierId] = useState('');
  const [paymentAmountPaise, setPaymentAmountPaise] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [paymentReference, setPaymentReference] = useState('');

  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [supplierEmail, setSupplierEmail] = useState('');
  const [supplierNotes, setSupplierNotes] = useState('');

  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [editSupplierName, setEditSupplierName] = useState('');
  const [editSupplierPhone, setEditSupplierPhone] = useState('');
  const [editSupplierEmail, setEditSupplierEmail] = useState('');
  const [editSupplierNotes, setEditSupplierNotes] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierDetail | null>(null);

  const [supplierId, setSupplierId] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [draftLines, setDraftLines] = useState<DraftLine[]>([
    { productId: '', orderedQuantity: '' },
  ]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const receiptKeysRef = useRef<Record<string, string>>({});

  async function load(filter = statusFilter) {
    const query = filter !== 'ALL' ? `?status=${encodeURIComponent(filter)}` : '';
    const [supplierRows, reportRows, productRows, purchaseRows, movementRows] = await Promise.all([
      adminRequest<Supplier[]>('/v1/admin/suppliers'),
      adminRequest<SupplierReport[]>('/v1/admin/suppliers/reports'),
      adminRequest<Product[]>('/v1/admin/products'),
      adminRequest<Purchase[]>(`/v1/admin/purchases${query}`),
      adminRequest<StockMovement[]>('/v1/admin/inventory/movements'),
    ]);
    const verifiedProducts = productRows.filter((product) => !product.isDemo);
    setSuppliers(supplierRows);
    setSupplierReports(reportRows);
    setProducts(verifiedProducts);
    setPurchases(purchaseRows);
    setMovements(movementRows.filter((m) => m.reason === 'PURCHASE_RECEIPT').slice(0, 20));

    const firstActiveSupplier = supplierRows.find((s) => s.isActive)?.id ?? '';
    if (!supplierId && firstActiveSupplier) setSupplierId(firstActiveSupplier);
    if (!paymentSupplierId && supplierRows[0]) setPaymentSupplierId(supplierRows[0].id);
    if (draftLines[0] && !draftLines[0].productId && verifiedProducts[0]) {
      setDraftLines([{ productId: verifiedProducts[0].id, orderedQuantity: '' }]);
    }
  }

  useEffect(() => {
    setLoading(true);
    load()
      .catch((e) => setError(e instanceof Error ? e.message : 'Purchases could not load.'))
      .finally(() => setLoading(false));
  }, []);

  async function createSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const supplier = await adminRequest<Supplier>('/v1/admin/suppliers', {
        method: 'POST',
        body: JSON.stringify({
          name: supplierName,
          phone: supplierPhone || null,
          email: supplierEmail || null,
          notes: supplierNotes || null,
        }),
      });
      setSupplierName('');
      setSupplierPhone('');
      setSupplierEmail('');
      setSupplierNotes('');
      await load();
      setSupplierId(supplier.id);
      setNotice('Supplier saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Supplier could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  function startEditSupplier(supplier: Supplier) {
    setEditingSupplierId(supplier.id);
    setEditSupplierName(supplier.name);
    setEditSupplierPhone(supplier.phone ?? '');
    setEditSupplierEmail(supplier.email ?? '');
    setEditSupplierNotes(supplier.notes ?? '');
  }

  async function saveSupplierEdit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest(`/v1/admin/suppliers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editSupplierName,
          phone: editSupplierPhone || null,
          email: editSupplierEmail || null,
          notes: editSupplierNotes || null,
        }),
      });
      setEditingSupplierId(null);
      await load();
      if (selectedSupplier?.id === id) {
        setSelectedSupplier(await adminRequest<SupplierDetail>(`/v1/admin/suppliers/${id}`));
      }
      setNotice('Supplier updated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Supplier could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleSupplierActive(supplier: Supplier) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest(`/v1/admin/suppliers/${supplier.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !supplier.isActive }),
      });
      await load();
      setNotice(supplier.isActive ? 'Supplier deactivated.' : 'Supplier activated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Supplier status could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  async function viewSupplierDetails(id: string) {
    setError('');
    try {
      setSelectedSupplier(await adminRequest<SupplierDetail>(`/v1/admin/suppliers/${id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Supplier details could not load.');
    }
  }

  function addDraftLine() {
    const used = new Set(draftLines.map((line) => line.productId));
    const nextProduct = products.find((p) => !used.has(p.id)) ?? products[0];
    setDraftLines([...draftLines, { productId: nextProduct?.id ?? '', orderedQuantity: '' }]);
  }

  function removeDraftLine(index: number) {
    if (draftLines.length <= 1) return;
    setDraftLines(draftLines.filter((_, i) => i !== index));
  }

  async function createPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validLines = draftLines
      .map((line) => ({
        productId: line.productId,
        orderedQuantity: Number(line.orderedQuantity),
      }))
      .filter((line) => line.productId && line.orderedQuantity >= 1);
    if (!supplierId || validLines.length === 0) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest('/v1/admin/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplierId,
          ...(orderNotes.trim() ? { notes: orderNotes.trim() } : {}),
          lines: validLines,
        }),
      });
      setOrderNotes('');
      setDraftLines([{ productId: products[0]?.id ?? '', orderedQuantity: '' }]);
      await load();
      setNotice('Purchase order created.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Purchase order could not be created.');
    } finally {
      setBusy(false);
    }
  }

  async function cancelPurchase(purchase: Purchase) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest(`/v1/admin/purchases/${purchase.id}/cancel`, { method: 'POST' });
      await load();
      setNotice(`Purchase order ${purchase.reference} cancelled.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Purchase order could not be cancelled.');
    } finally {
      setBusy(false);
    }
  }

  function getLineReceiptKey(lineId: string) {
    if (!receiptKeysRef.current[lineId]) {
      receiptKeysRef.current[lineId] = crypto.randomUUID();
    }
    return receiptKeysRef.current[lineId];
  }

  function resetLineReceiptKey(lineId: string) {
    delete receiptKeysRef.current[lineId];
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentSupplierId || Number(paymentAmountPaise) < 1) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest(`/v1/admin/suppliers/${paymentSupplierId}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amountPaise: Number(paymentAmountPaise),
          method: paymentMethod,
          reference: paymentReference || null,
        }),
      });
      setPaymentAmountPaise('');
      setPaymentReference('');
      await load();
      setNotice('Supplier payment recorded.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Supplier payment could not be recorded.');
    } finally {
      setBusy(false);
    }
  }

  async function recordReturn(
    event: FormEvent<HTMLFormElement>,
    purchase: Purchase,
    line: PurchaseLine,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest(`/v1/admin/purchases/${purchase.id}/returns`, {
        method: 'POST',
        body: JSON.stringify({
          reason: String(form.get('reason') || 'Supplier return'),
          lines: [
            {
              purchaseOrderLineId: line.id,
              quantity: Number(form.get('quantity')),
              unitCostPaise: Number(form.get('unitCostPaise') ?? line.lastUnitCostPaise ?? 0),
              deductFromStock: form.get('deductFromStock') === 'on',
            },
          ],
        }),
      });
      await load();
      setNotice('Purchase return recorded.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Purchase return could not be recorded.');
    } finally {
      setBusy(false);
    }
  }

  async function receive(
    event: FormEvent<HTMLFormElement>,
    purchase: Purchase,
    line: PurchaseLine,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    const idempotencyKey = getLineReceiptKey(line.id);
    try {
      await adminRequest('/v1/admin/purchases/' + purchase.id + '/receive', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          lines: [
            {
              purchaseOrderLineId: line.id,
              receivedQuantity: Number(form.get('receivedQuantity')),
              damagedQuantity: Number(form.get('damagedQuantity') || 0),
              unitCostPaise: Number(form.get('unitCostPaise')),
            },
          ],
        }),
      });
      resetLineReceiptKey(line.id);
      await load();
      setNotice(
        'Receipt recorded. Accepted units were added to stock; damaged units were excluded.',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Receipt could not be recorded.');
    } finally {
      setBusy(false);
    }
  }

  const activeSuppliers = suppliers.filter((s) => s.isActive);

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
          <Link className="active" href="/purchases">
            Suppliers & purchases
          </Link>
          <Link href="/orders">Orders</Link>
          <Link href="/pos">Point of sale</Link>
          <Link href="/reports">Sales reports</Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Suppliers & purchases</h1>
          <span className="tag">Stock receiving</span>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {loading ? (
          <section className="panel">
            <p>Loading suppliers and purchase orders…</p>
          </section>
        ) : (
          <>
            <section className="panel">
              <h2>Add supplier</h2>
              <p className="hint">Enter real supplier details provided by the store.</p>
              <form className="stock-form" onSubmit={createSupplier}>
                <input
                  aria-label="Supplier name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Supplier name"
                />
                <input
                  aria-label="Supplier phone"
                  maxLength={30}
                  value={supplierPhone}
                  onChange={(e) => setSupplierPhone(e.target.value)}
                  placeholder="Phone (optional)"
                />
                <input
                  aria-label="Supplier email"
                  type="email"
                  maxLength={254}
                  value={supplierEmail}
                  onChange={(e) => setSupplierEmail(e.target.value)}
                  placeholder="Email (optional)"
                />
                <input
                  aria-label="Supplier notes"
                  maxLength={1000}
                  value={supplierNotes}
                  onChange={(e) => setSupplierNotes(e.target.value)}
                  placeholder="Notes (optional)"
                />
                <button disabled={busy}>Save supplier</button>
              </form>
              {suppliers.length === 0 ? (
                <p>No suppliers recorded yet.</p>
              ) : (
                suppliers.map((s) => (
                  <article className="admin-product" key={s.id}>
                    <div>
                      <strong>
                        {s.name} · {s.isActive ? 'Active' : 'Inactive'}
                      </strong>
                      <small>
                        {s.phone ? `Phone: ${s.phone} · ` : ''}
                        {s.email ? `Email: ${s.email} · ` : ''}
                        Orders: {s._count?.purchases ?? 0}
                        {s.notes ? ` · ${s.notes}` : ''}
                      </small>
                      {editingSupplierId === s.id && (
                        <form className="stock-form" onSubmit={(e) => saveSupplierEdit(e, s.id)}>
                          <input
                            aria-label="Edit supplier name"
                            required
                            minLength={2}
                            maxLength={120}
                            value={editSupplierName}
                            onChange={(e) => setEditSupplierName(e.target.value)}
                          />
                          <input
                            aria-label="Edit supplier phone"
                            maxLength={30}
                            value={editSupplierPhone}
                            onChange={(e) => setEditSupplierPhone(e.target.value)}
                            placeholder="Phone"
                          />
                          <input
                            aria-label="Edit supplier email"
                            type="email"
                            maxLength={254}
                            value={editSupplierEmail}
                            onChange={(e) => setEditSupplierEmail(e.target.value)}
                            placeholder="Email"
                          />
                          <input
                            aria-label="Edit supplier notes"
                            maxLength={1000}
                            value={editSupplierNotes}
                            onChange={(e) => setEditSupplierNotes(e.target.value)}
                            placeholder="Notes"
                          />
                          <button disabled={busy}>Update supplier</button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setEditingSupplierId(null)}
                          >
                            Cancel
                          </button>
                        </form>
                      )}
                    </div>
                    <div className="stock-form">
                      <button type="button" disabled={busy} onClick={() => startEditSupplier(s)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => viewSupplierDetails(s.id)}
                      >
                        Details
                      </button>
                      <button type="button" disabled={busy} onClick={() => toggleSupplierActive(s)}>
                        {s.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </article>
                ))
              )}
              {selectedSupplier && (
                <div className="panel">
                  <h3>Supplier details: {selectedSupplier.name}</h3>
                  <p>
                    Status: {selectedSupplier.isActive ? 'Active' : 'Inactive'} · Phone:{' '}
                    {selectedSupplier.phone || '—'} · Email: {selectedSupplier.email || '—'}
                  </p>
                  {selectedSupplier.notes && <p>Notes: {selectedSupplier.notes}</p>}
                  <p>Purchase orders: {selectedSupplier.purchases.length}</p>
                  <button type="button" onClick={() => setSelectedSupplier(null)}>
                    Close details
                  </button>
                </div>
              )}
            </section>

            <section className="panel">
              <h2>Create purchase order</h2>
              <p className="hint">
                Only verified products can be ordered. Record unit cost from the supplier receipt.
              </p>
              {activeSuppliers.length === 0 || products.length === 0 ? (
                <p>Add an active supplier and verified products before creating a purchase.</p>
              ) : (
                <form onSubmit={createPurchase}>
                  <div className="stock-form">
                    <select
                      aria-label="Supplier"
                      value={supplierId}
                      onChange={(e) => setSupplierId(e.target.value)}
                    >
                      {activeSuppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Purchase order notes"
                      maxLength={1000}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Order notes (optional)"
                    />
                  </div>
                  {draftLines.map((line, index) => (
                    <div className="stock-form" key={index}>
                      <select
                        aria-label="Product"
                        value={line.productId}
                        onChange={(e) => {
                          const next = [...draftLines];
                          next[index] = { ...line, productId: e.target.value };
                          setDraftLines(next);
                        }}
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} · {p.sku}
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label="Ordered quantity"
                        type="number"
                        min="1"
                        max="100000"
                        required
                        value={line.orderedQuantity}
                        onChange={(e) => {
                          const next = [...draftLines];
                          next[index] = { ...line, orderedQuantity: e.target.value };
                          setDraftLines(next);
                        }}
                        placeholder="Quantity"
                      />
                      {draftLines.length > 1 && (
                        <button type="button" onClick={() => removeDraftLine(index)}>
                          Remove line
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="stock-form">
                    <button type="button" disabled={busy} onClick={addDraftLine}>
                      Add line
                    </button>
                    <button disabled={busy}>Create order</button>
                  </div>
                </form>
              )}
            </section>

            <section className="panel">
              <h2>Purchase orders</h2>
              <div className="stock-form">
                <label htmlFor="po-status-filter">Filter status</label>
                <select
                  id="po-status-filter"
                  value={statusFilter}
                  onChange={async (e) => {
                    const next = e.target.value;
                    setStatusFilter(next);
                    await load(next);
                  }}
                >
                  <option value="ALL">All</option>
                  <option value="OPEN">Open</option>
                  <option value="PARTIALLY_RECEIVED">Partially received</option>
                  <option value="RECEIVED">Received</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
              {purchases.length === 0 ? (
                <p>No purchase orders recorded.</p>
              ) : (
                purchases.map((purchase) => (
                  <article className="admin-product" key={purchase.id}>
                    <div>
                      <strong>
                        {purchase.reference} · {purchase.supplier.name} · {purchase.status}
                      </strong>
                      {purchase.notes && <small>Notes: {purchase.notes}</small>}
                      {purchase.status === 'OPEN' && (
                        <div className="stock-form">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => cancelPurchase(purchase)}
                          >
                            Cancel order
                          </button>
                        </div>
                      )}
                      {purchase.lines.map((line) => (
                        <div key={line.id}>
                          <small>
                            {line.product.name} ({line.product.sku}) · received{' '}
                            {line.receivedQuantity}/{line.orderedQuantity}
                            {line.lastUnitCostPaise !== null
                              ? ` · last cost ${formatInr(line.lastUnitCostPaise)} (${line.lastUnitCostPaise} paise)`
                              : ''}
                          </small>
                          {line.receivedQuantity < line.orderedQuantity &&
                            purchase.status !== 'CANCELLED' && (
                              <form
                                className="stock-form"
                                onSubmit={(event) => receive(event, purchase, line)}
                                onChange={() => resetLineReceiptKey(line.id)}
                              >
                                <input
                                  aria-label="Received quantity"
                                  name="receivedQuantity"
                                  type="number"
                                  min="1"
                                  max={line.orderedQuantity - line.receivedQuantity}
                                  required
                                  placeholder="Received"
                                />
                                <input
                                  aria-label="Damaged quantity"
                                  name="damagedQuantity"
                                  type="number"
                                  min="0"
                                  defaultValue="0"
                                  placeholder="Damaged"
                                />
                                <input
                                  aria-label="Actual unit cost in paise"
                                  name="unitCostPaise"
                                  type="number"
                                  min="0"
                                  required
                                  placeholder="Actual unit cost (paise)"
                                />
                                <button disabled={busy}>Record receipt</button>
                              </form>
                            )}
                          {line.receivedQuantity > 0 && purchase.status !== 'CANCELLED' && (
                            <form
                              className="stock-form"
                              onSubmit={(event) => recordReturn(event, purchase, line)}
                            >
                              <input
                                aria-label="Return quantity"
                                name="quantity"
                                type="number"
                                min="1"
                                max={line.receivedQuantity}
                                required
                                placeholder="Return qty"
                              />
                              <input
                                aria-label="Return unit cost in paise"
                                name="unitCostPaise"
                                type="number"
                                min="0"
                                defaultValue={line.lastUnitCostPaise ?? 0}
                                required
                                placeholder="Cost (paise)"
                              />
                              <input
                                aria-label="Return reason"
                                name="reason"
                                minLength={3}
                                required
                                placeholder="Return reason"
                              />
                              <label>
                                <input type="checkbox" name="deductFromStock" defaultChecked />{' '}
                                Deduct sellable stock
                              </label>
                              <button disabled={busy}>Record return</button>
                            </form>
                          )}
                        </div>
                      ))}
                      {purchase.receipts.length > 0 && (
                        <div>
                          <small>
                            Receipts ({purchase.receipts.length}):{' '}
                            {purchase.receipts
                              .map((r) => {
                                const totalPaise = r.lines.reduce(
                                  (sum, rl) => sum + rl.receivedQuantity * rl.unitCostPaise,
                                  0,
                                );
                                const accepted = r.lines.reduce(
                                  (sum, rl) => sum + (rl.receivedQuantity - rl.damagedQuantity),
                                  0,
                                );
                                const damaged = r.lines.reduce(
                                  (sum, rl) => sum + rl.damagedQuantity,
                                  0,
                                );
                                return `${accepted} accepted / ${damaged} damaged · ${formatInr(totalPaise)}`;
                              })
                              .join(' | ')}
                          </small>
                        </div>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>

            <section className="panel">
              <h2>Supplier balances & payments</h2>
              {suppliers.length > 0 && (
                <form className="stock-form" onSubmit={recordPayment}>
                  <select
                    aria-label="Payment supplier"
                    value={paymentSupplierId}
                    onChange={(e) => setPaymentSupplierId(e.target.value)}
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Payment amount in paise"
                    type="number"
                    min="1"
                    required
                    value={paymentAmountPaise}
                    onChange={(e) => setPaymentAmountPaise(e.target.value)}
                    placeholder="Amount (paise)"
                  />
                  <select
                    aria-label="Payment method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <input
                    aria-label="Payment reference"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="Reference (optional)"
                  />
                  <button disabled={busy}>Record payment</button>
                </form>
              )}
              {supplierReports.length === 0 ? (
                <p>No supplier financial records yet.</p>
              ) : (
                supplierReports.map((r) => (
                  <article className="admin-product" key={r.id}>
                    <div>
                      <strong>
                        {r.name} · Outstanding {formatInr(r.outstandingBalancePaise)}
                      </strong>
                      <small>
                        POs: {r.purchaseCount} · Received: {formatInr(r.totalReceivedPaise)} ·
                        Returned: {formatInr(r.totalReturnedPaise)} · Paid:{' '}
                        {formatInr(r.totalPaidPaise)}
                      </small>
                    </div>
                  </article>
                ))
              )}
            </section>

            <section className="panel">
              <h2>Recent purchase stock movements</h2>
              {movements.length === 0 ? (
                <p>No purchase stock movements recorded yet.</p>
              ) : (
                movements.map((m) => (
                  <article className="admin-product" key={m.id}>
                    <div>
                      <strong>
                        {m.product.name} ({m.product.sku}) · +{m.quantity}
                      </strong>
                      <small>
                        {m.reason} · {new Date(m.createdAt).toLocaleString()}
                      </small>
                    </div>
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
