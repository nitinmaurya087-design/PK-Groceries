'use client';
import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest, adminToken } from '@/lib/api';
type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  isDemo: boolean;
  _count?: { products: number };
};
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
  const [categoryForm, setCategoryForm] = useState({ name: '', slug: '', description: '' });
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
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
  function categoryValues() {
    return {
      name: categoryForm.name.trim(),
      slug: categoryForm.slug.trim().toLowerCase(),
      ...(categoryForm.description.trim() ? { description: categoryForm.description.trim() } : {}),
    };
  }
  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await adminRequest(`/v1/admin/categories${editingCategory ? `/${editingCategory}` : ''}`, {
        method: editingCategory ? 'PATCH' : 'POST',
        body: JSON.stringify(categoryValues()),
      });
      setCategoryForm({ name: '', slug: '', description: '' });
      setEditingCategory(null);
      await load();
      setMessage(editingCategory ? 'Category updated.' : 'Category created.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Category could not be saved.');
    } finally {
      setBusy(false);
    }
  }
  async function toggleCategory(category: Category) {
    setBusy(true);
    setMessage('');
    try {
      await adminRequest(`/v1/admin/categories/${category.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !category.isActive }),
      });
      await load();
      setMessage(`${category.name} ${category.isActive ? 'deactivated' : 'activated'}.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Category status could not be changed.');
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
          <Link href="/settings">Delivery settings</Link>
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
                {categories
                  .filter((c) => c.isActive)
                  .map((c) => (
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
          <h2>Categories and product assignment</h2>
          <p className="hint">
            Assign products with the Category field above. Deactivated categories and their products
            are hidden from the customer catalogue.
          </p>
          <form className="product-form" onSubmit={saveCategory}>
            <label>
              Category name
              <input
                required
                minLength={2}
                maxLength={100}
                value={categoryForm.name}
                onChange={(e) =>
                  setCategoryForm({
                    ...categoryForm,
                    name: e.target.value,
                    slug: editingCategory
                      ? categoryForm.slug
                      : e.target.value
                          .toLowerCase()
                          .trim()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/(^-|-$)/g, ''),
                  })
                }
                placeholder="e.g. Breakfast"
              />
            </label>
            <label>
              URL slug
              <input
                required
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                value={categoryForm.slug}
                onChange={(e) => setCategoryForm({ ...categoryForm, slug: e.target.value })}
                placeholder="breakfast"
              />
            </label>
            <label className="wide">
              Description
              <input
                maxLength={500}
                value={categoryForm.description}
                onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
              />
            </label>
            <div className="wide">
              <button disabled={busy}>
                {busy ? 'Saving…' : editingCategory ? 'Save category' : 'Create category'}
              </button>
              {editingCategory && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCategory(null);
                    setCategoryForm({ name: '', slug: '', description: '' });
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
          {categories.map((c) => (
            <article className="admin-product" key={c.id}>
              <div>
                <strong>
                  {c.name} {c.isDemo && <span className="tag">Demo</span>}
                </strong>
                <small>
                  /{c.slug} · {c._count?.products ?? 0} assigned products ·{' '}
                  {c.isActive ? 'Active' : 'Inactive'}
                </small>
              </div>
              <button
                disabled={busy}
                onClick={() => {
                  setEditingCategory(c.id);
                  setCategoryForm({ name: c.name, slug: c.slug, description: c.description ?? '' });
                }}
              >
                Edit
              </button>
              <button disabled={busy} className="secondary" onClick={() => toggleCategory(c)}>
                {c.isActive ? 'Deactivate' : 'Activate'}
              </button>
            </article>
          ))}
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
