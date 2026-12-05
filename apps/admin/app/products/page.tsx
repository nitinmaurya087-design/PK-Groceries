'use client';
import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest, adminToken } from '@/lib/api';
type Category = { id: string; name: string };
type Product = {
  id: string;
  name: string;
  categoryId: string;
  sku: string;
  unitLabel: string;
  description: string | null;
  imageUrl: string | null;
  pricePaise: number;
  stockQty: number;
  lowStockAt: number;
  isActive: boolean;
  isDemo: boolean;
};
const empty = {
  name: '',
  categoryId: '',
  sku: '',
  unitLabel: 'each',
  description: '',
  imageUrl: '',
  price: '',
  lowStockAt: '5',
  stockQty: '0',
  isDemo: false,
};
export default function ProductsPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    const [c, p] = await Promise.all([
      adminRequest<Category[]>('/v1/admin/categories'),
      adminRequest<Product[]>('/v1/admin/products'),
    ]);
    setCategories(c);
    setProducts(p);
  }
  useEffect(() => {
    if (!adminToken()) {
      window.location.replace('/login');
      return;
    }
    load().catch((e) =>
      setMessage(e instanceof Error ? e.message : 'Product list could not load.'),
    );
  }, []);
  function edit(product: Product) {
    setEditing(product.id);
    setForm({
      name: product.name,
      categoryId: product.categoryId,
      sku: product.sku,
      unitLabel: product.unitLabel,
      description: product.description ?? '',
      imageUrl: product.imageUrl ?? '',
      price: (product.pricePaise / 100).toFixed(2),
      lowStockAt: String(product.lowStockAt),
      stockQty: String(product.stockQty),
      isDemo: product.isDemo,
    });
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const data = {
      name: form.name,
      categoryId: form.categoryId,
      sku: form.sku,
      unitLabel: form.unitLabel,
      description: form.description || undefined,
      imageUrl: form.imageUrl || undefined,
      pricePaise: Math.round(Number(form.price) * 100),
      lowStockAt: Number(form.lowStockAt),
      isActive: true,
      ...(!editing ? { stockQty: Number(form.stockQty) } : { isDemo: form.isDemo }),
    };
    try {
      if (editing) {
        await adminRequest(`/v1/admin/products/${editing}`, {
          method: 'PATCH',
          body: JSON.stringify(data),
        });
      } else
        await adminRequest('/v1/admin/products', { method: 'POST', body: JSON.stringify(data) });
      setForm(empty);
      setEditing(null);
      await load();
      setMessage(editing ? 'Product changes saved.' : 'Product created.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Product could not be saved.');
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
          <Link className="active" href="/products">
            Products & categories
          </Link>
          <Link href="/inventory">Inventory</Link>
          <Link href="/orders">Orders</Link>
          <Link href="/pos">Point of sale</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Products</h1>
          <span className="tag">Changes save to PostgreSQL</span>
        </header>
        <section className="panel">
          <h2>{editing ? 'Edit product' : 'Add a product'}</h2>
          <p className="hint">
            Initial stock is recorded as an inventory movement. Adjust future stock on the Inventory
            page.
          </p>
          <form className="product-form" onSubmit={save}>
            <label>
              Product name
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Whole wheat atta 5 kg"
              />
            </label>
            <label>
              Category
              <select
                required
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                <option value="">Choose a category</option>
                {categories.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              SKU
              <input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="e.g. ATTA-005"
              />
            </label>
            <label>
              Price (INR)
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </label>
            <label>
              Unit label
              <input
                required
                value={form.unitLabel}
                onChange={(e) => setForm({ ...form, unitLabel: e.target.value })}
                placeholder="e.g. 5 kg"
              />
            </label>
            <label>
              Low-stock threshold
              <input
                required
                type="number"
                min="0"
                value={form.lowStockAt}
                onChange={(e) => setForm({ ...form, lowStockAt: e.target.value })}
              />
            </label>
            {!editing && (
              <label>
                Opening stock
                <input
                  required
                  type="number"
                  min="0"
                  value={form.stockQty}
                  onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
                />
              </label>
            )}
            <label>
              Product image URL (optional)
              <input
                type="url"
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="https://…"
              />
            </label>
            {editing && (
              <label className="wide checkbox-label">
                <input
                  type="checkbox"
                  checked={form.isDemo}
                  onChange={(e) => setForm({ ...form, isDemo: e.target.checked })}
                />
                Keep marked as demo data. Uncheck only after verifying actual store details.
              </label>
            )}
            <label className="wide">
              Description
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                maxLength={2000}
              />
            </label>
            <div className="wide">
              <button disabled={busy || !categories.length}>
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Create product'}
              </button>
              {editing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setForm(empty);
                  }}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>
          {message && <p role="status">{message}</p>}
        </section>
        <section className="panel">
          <h2>Catalog ({products.length})</h2>
          {products.map((p) => (
            <article className="admin-product" key={p.id}>
              <div>
                <strong>{p.name}</strong>
                <small>
                  {p.sku} · ₹{(p.pricePaise / 100).toFixed(2)} · {p.stockQty} in stock ·{' '}
                  {p.isDemo ? 'Demo data' : 'Store listing'}
                </small>
              </div>
              <button onClick={() => edit(p)}>Edit details</button>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
