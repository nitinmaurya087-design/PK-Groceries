'use client';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { adminRequest } from '@/lib/api';
import { AdminShell } from '@/components/AdminShell';
import {
  CsvImportParseResult,
  PRODUCT_CSV_TEMPLATE,
  parseProductImportCsv,
} from '@/lib/csv-import';
type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  isDemo: boolean;
  _count?: { products: number };
};
type ProductVariant = {
  id: string;
  name: string;
  sku: string;
  pricePaise: number;
  stockQty: number;
  isActive: boolean;
};
type ProductImage = {
  id: string;
  url: string;
  isPrimary: boolean;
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
  variants?: ProductVariant[];
  images?: ProductImage[];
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
  const [csvPreview, setCsvPreview] = useState<CsvImportParseResult | null>(null);
  const [csvFileName, setCsvFileName] = useState('');
  const [importSummary, setImportSummary] = useState('');
  const [variantDraft, setVariantDraft] = useState<
    Record<string, { name: string; sku: string; priceInr: string; stockQty: string }>
  >({});
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'ACTIVE' | 'INACTIVE' | 'STORE' | 'DEMO'
  >('ALL');
  const [sortBy, setSortBy] = useState<'NEWEST' | 'NAME_ASC' | 'PRICE_ASC' | 'STOCK_ASC'>('NEWEST');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
  async function load() {
    const [c, p] = await Promise.all([
      adminRequest<Category[]>('/v1/admin/categories'),
      adminRequest<Product[]>('/v1/admin/products'),
    ]);
    setCategories(c);
    setProducts(p);
  }
  useEffect(() => {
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
  function downloadCsvTemplate() {
    const blob = new Blob([PRODUCT_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'pk-groceries-catalogue-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }
  async function handleCsvFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setImportSummary('');
    setMessage('');
    if (!file) {
      setCsvPreview(null);
      setCsvFileName('');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.csv') && !file.type.includes('csv')) {
      setCsvPreview({
        headerError: 'Please select a valid .csv file.',
        rows: [],
        validRows: [],
      });
      setCsvFileName(file.name);
      return;
    }
    const text = await file.text();
    const parsed = parseProductImportCsv(text, {
      activeCategorySlugs: new Set(categories.filter((c) => c.isActive).map((c) => c.slug)),
      existingSkus: new Set(products.map((p) => p.sku.toLowerCase())),
    });
    setCsvPreview(parsed);
    setCsvFileName(file.name);
  }
  async function addVariant(event: FormEvent<HTMLFormElement>, productId: string) {
    event.preventDefault();
    const draft = variantDraft[productId];
    if (!draft) return;
    setBusy(true);
    setMessage('');
    try {
      await adminRequest(`/v1/admin/products/${productId}/variants`, {
        method: 'POST',
        body: JSON.stringify({
          name: draft.name,
          sku: draft.sku,
          pricePaise: Math.round(Number(draft.priceInr) * 100),
          stockQty: Number(draft.stockQty || 0),
        }),
      });
      setVariantDraft((curr) => ({
        ...curr,
        [productId]: { name: '', sku: '', priceInr: '', stockQty: '0' },
      }));
      await load();
      setMessage('Variant added.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Variant could not be added.');
    } finally {
      setBusy(false);
    }
  }
  async function uploadImage(event: ChangeEvent<HTMLInputElement>, productId: string) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]!);
      const base64Data = btoa(binary);
      await adminRequest(`/v1/admin/products/${productId}/images`, {
        method: 'POST',
        body: JSON.stringify({ mimeType: file.type, base64Data, isPrimary: true }),
      });
      await load();
      setMessage('Product image uploaded.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Image upload failed.');
    } finally {
      setBusy(false);
    }
  }
  async function commitCsvImport() {
    if (!csvPreview || csvPreview.validRows.length === 0) return;
    setBusy(true);
    setMessage('');
    setImportSummary('');
    try {
      const res = await adminRequest<{ importedCount: number }>('/v1/admin/products/import', {
        method: 'POST',
        body: JSON.stringify({ rows: csvPreview.validRows }),
      });
      const failedCount = csvPreview.rows.filter((r) => !r.valid).length;
      setImportSummary(
        `Imported ${res.importedCount} product(s). ${failedCount} invalid row(s) were skipped.`,
      );
      setCsvPreview(null);
      setCsvFileName('');
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Bulk CSV import failed.');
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
  async function toggleProductActive(product: Product) {
    setBusy(true);
    setMessage('');
    try {
      await adminRequest(`/v1/admin/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !product.isActive }),
      });
      await load();
      setMessage(`${product.name} ${product.isActive ? 'deactivated' : 'activated'}.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Product status could not be changed.');
    } finally {
      setBusy(false);
    }
  }
  async function toggleVariantActive(productId: string, variant: ProductVariant) {
    setBusy(true);
    setMessage('');
    try {
      await adminRequest(`/v1/admin/products/${productId}/variants/${variant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !variant.isActive }),
      });
      await load();
      setMessage(`Variant ${variant.name} ${variant.isActive ? 'deactivated' : 'activated'}.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Variant could not be updated.');
    } finally {
      setBusy(false);
    }
  }
  async function deleteVariant(productId: string, variant: ProductVariant) {
    setBusy(true);
    setMessage('');
    try {
      await adminRequest(`/v1/admin/products/${productId}/variants/${variant.id}`, {
        method: 'DELETE',
      });
      await load();
      setMessage(`Variant ${variant.name} deleted.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Variant could not be deleted.');
    } finally {
      setBusy(false);
    }
  }
  async function setPrimaryImage(productId: string, imageId: string) {
    setBusy(true);
    setMessage('');
    try {
      await adminRequest(`/v1/admin/products/${productId}/images/${imageId}/primary`, {
        method: 'PATCH',
      });
      await load();
      setMessage('Primary product image updated.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not set primary image.');
    } finally {
      setBusy(false);
    }
  }
  async function deleteImage(productId: string, imageId: string) {
    setBusy(true);
    setMessage('');
    try {
      await adminRequest(`/v1/admin/products/${productId}/images/${imageId}`, {
        method: 'DELETE',
      });
      await load();
      setMessage('Product image deleted.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not delete image.');
    } finally {
      setBusy(false);
    }
  }
  const filteredProducts = products
    .filter((p) => {
      if (categoryFilter !== 'ALL' && p.categoryId !== categoryFilter) return false;
      if (statusFilter === 'ACTIVE' && !p.isActive) return false;
      if (statusFilter === 'INACTIVE' && p.isActive) return false;
      if (statusFilter === 'STORE' && p.isDemo) return false;
      if (statusFilter === 'DEMO' && !p.isDemo) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.variants ?? []).some(
          (v) => v.name.toLowerCase().includes(q) || v.sku.toLowerCase().includes(q),
        )
      );
    })
    .sort((a, b) => {
      if (sortBy === 'NAME_ASC') return a.name.localeCompare(b.name);
      if (sortBy === 'PRICE_ASC') return a.pricePaise - b.pricePaise;
      if (sortBy === 'STOCK_ASC') return a.stockQty - b.stockQty;
      return 0;
    });
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedProducts = filteredProducts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  return (
    <AdminShell
      active="/products"
      title="Products"
      subtitle="Manage catalogue listings, categories, variants, images, and bulk CSV imports"
      breadcrumbs={[{ label: 'Products & categories' }]}
      actions={<span className="tag">Changes save to PostgreSQL</span>}
    >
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
        <h2>Bulk CSV product import</h2>
        <p className="hint">
          Download the template, replace DEMO rows with real store products, and preview before
          importing.
        </p>
        <div className="stock-form">
          <button type="button" className="secondary" onClick={downloadCsvTemplate}>
            Download CSV template
          </button>
          <input
            aria-label="Upload product CSV"
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={(e) => void handleCsvFile(e)}
          />
        </div>
        {importSummary && <p role="status">{importSummary}</p>}
        {csvPreview && (
          <div style={{ marginTop: 12 }}>
            <p>
              <strong>File:</strong> {csvFileName} · Valid rows: {csvPreview.validRows.length} ·
              Invalid rows: {csvPreview.rows.filter((r) => !r.valid).length}
            </p>
            {csvPreview.headerError ? (
              <p role="alert" className="error">
                {csvPreview.headerError}
              </p>
            ) : (
              <>
                {csvPreview.rows.map((row) => (
                  <p key={row.rowNumber}>
                    Row {row.rowNumber} ({row.rawSku || 'no SKU'} — {row.rawName || 'no name'}):{' '}
                    {row.valid ? (
                      <strong>Valid (₹{((row.data?.pricePaise ?? 0) / 100).toFixed(2)})</strong>
                    ) : (
                      <span className="error">{row.errors.join(' ')}</span>
                    )}
                  </p>
                ))}
                <button
                  type="button"
                  disabled={busy || csvPreview.validRows.length === 0}
                  onClick={() => void commitCsvImport()}
                >
                  {busy ? 'Importing…' : `Import ${csvPreview.validRows.length} valid product(s)`}
                </button>
              </>
            )}
          </div>
        )}
      </section>
      <section className="panel">
        <h2>
          Catalog ({filteredProducts.length} of {products.length})
        </h2>
        <div className="stock-form" style={{ marginBottom: 12 }}>
          <input
            aria-label="Search catalog products"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search name or SKU…"
          />
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status or type"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE' | 'STORE' | 'DEMO');
              setPage(1);
            }}
          >
            <option value="ALL">All products</option>
            <option value="STORE">Store listings only</option>
            <option value="DEMO">Demo listings only</option>
            <option value="ACTIVE">Active only</option>
            <option value="INACTIVE">Inactive only</option>
          </select>
          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'NEWEST' | 'NAME_ASC' | 'PRICE_ASC' | 'STOCK_ASC')
            }
          >
            <option value="NEWEST">Newest first</option>
            <option value="NAME_ASC">Name A–Z</option>
            <option value="PRICE_ASC">Price low–high</option>
            <option value="STOCK_ASC">Stock low–high</option>
          </select>
        </div>
        {pagedProducts.length === 0 ? (
          <p>No products match your search or filters.</p>
        ) : (
          pagedProducts.map((p) => (
            <article className="admin-product" key={p.id}>
              <div>
                <strong>
                  {p.name} {!p.isActive && <span className="tag">Inactive</span>}{' '}
                  {p.isDemo && <span className="tag">Demo</span>}
                </strong>
                <small>
                  {p.sku} · ₹{(p.pricePaise / 100).toFixed(2)} · {p.stockQty} in stock ·{' '}
                  {p.isDemo ? 'Demo data' : 'Store listing'} · {p.isActive ? 'Active' : 'Inactive'}{' '}
                  · Images: {p.images?.length ?? 0} · Variants: {p.variants?.length ?? 0}
                </small>
                {(p.variants?.length ?? 0) > 0 && (
                  <div style={{ marginTop: 6 }}>
                    {p.variants!.map((v) => (
                      <div key={v.id} className="stock-form" style={{ marginTop: 4 }}>
                        <small>
                          {v.name} ({v.sku}) · ₹{(v.pricePaise / 100).toFixed(2)} · Stock:{' '}
                          {v.stockQty} · {v.isActive ? 'Active' : 'Inactive'}
                        </small>
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => void toggleVariantActive(p.id, v)}
                        >
                          {v.isActive ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => void deleteVariant(p.id, v)}
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {(p.images?.length ?? 0) > 0 && (
                  <div className="stock-form" style={{ marginTop: 6 }}>
                    {p.images!.map((img) => (
                      <div key={img.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <small>{img.isPrimary ? 'Primary image' : 'Gallery image'}</small>
                        {!img.isPrimary && (
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            onClick={() => void setPrimaryImage(p.id, img.id)}
                          >
                            Make primary
                          </button>
                        )}
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => void deleteImage(p.id, img.id)}
                        >
                          Remove image
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <form className="stock-form" onSubmit={(e) => void addVariant(e, p.id)}>
                  <input
                    aria-label={`Variant name for ${p.sku}`}
                    required
                    placeholder="Variant (e.g. 500 g)"
                    value={variantDraft[p.id]?.name ?? ''}
                    onChange={(e) =>
                      setVariantDraft({
                        ...variantDraft,
                        [p.id]: {
                          name: e.target.value,
                          sku: variantDraft[p.id]?.sku ?? '',
                          priceInr: variantDraft[p.id]?.priceInr ?? '',
                          stockQty: variantDraft[p.id]?.stockQty ?? '0',
                        },
                      })
                    }
                  />
                  <input
                    aria-label={`Variant SKU for ${p.sku}`}
                    required
                    placeholder="Variant SKU"
                    value={variantDraft[p.id]?.sku ?? ''}
                    onChange={(e) =>
                      setVariantDraft({
                        ...variantDraft,
                        [p.id]: {
                          name: variantDraft[p.id]?.name ?? '',
                          sku: e.target.value,
                          priceInr: variantDraft[p.id]?.priceInr ?? '',
                          stockQty: variantDraft[p.id]?.stockQty ?? '0',
                        },
                      })
                    }
                  />
                  <input
                    aria-label={`Variant price INR for ${p.sku}`}
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="Price (INR)"
                    value={variantDraft[p.id]?.priceInr ?? ''}
                    onChange={(e) =>
                      setVariantDraft({
                        ...variantDraft,
                        [p.id]: {
                          name: variantDraft[p.id]?.name ?? '',
                          sku: variantDraft[p.id]?.sku ?? '',
                          priceInr: e.target.value,
                          stockQty: variantDraft[p.id]?.stockQty ?? '0',
                        },
                      })
                    }
                  />
                  <input
                    aria-label={`Variant stock for ${p.sku}`}
                    type="number"
                    min="0"
                    placeholder="Stock"
                    value={variantDraft[p.id]?.stockQty ?? '0'}
                    onChange={(e) =>
                      setVariantDraft({
                        ...variantDraft,
                        [p.id]: {
                          name: variantDraft[p.id]?.name ?? '',
                          sku: variantDraft[p.id]?.sku ?? '',
                          priceInr: variantDraft[p.id]?.priceInr ?? '',
                          stockQty: e.target.value,
                        },
                      })
                    }
                  />
                  <button disabled={busy}>Add variant</button>
                </form>
                <div className="stock-form">
                  <label>
                    Upload image:{' '}
                    <input
                      aria-label={`Upload image for ${p.sku}`}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={busy}
                      onChange={(e) => void uploadImage(e, p.id)}
                    />
                  </label>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <button onClick={() => edit(p)}>Edit details</button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => void toggleProductActive(p)}
                >
                  {p.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </article>
          ))
        )}
        {totalPages > 1 && (
          <div className="stock-form" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="secondary"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span>
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              className="secondary"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </AdminShell>
  );
}
