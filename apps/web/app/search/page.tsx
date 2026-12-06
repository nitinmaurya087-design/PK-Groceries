import Link from 'next/link';
import { ProductThumbnail } from '@/components/product-thumbnail';
type Product = {
  id: string;
  slug: string;
  name: string;
  unitLabel: string;
  pricePaise: number;
  stockQty: number;
  isDemo: boolean;
  imageUrl?: string | null;
  images?: Array<{ id: string; url: string; altText: string | null; isPrimary: boolean }>;
};
type Category = { id: string; name: string; slug: string };
const api = process.env.API_URL ?? 'http://localhost:4000';
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    categoryId?: string;
    sort?: string;
    inStock?: string;
    minPrice?: string;
    maxPrice?: string;
  }>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.categoryId) query.set('categoryId', params.categoryId);
  if (params.sort) query.set('sort', params.sort);
  if (params.inStock) query.set('inStock', params.inStock);
  if (params.minPrice && Number(params.minPrice) >= 0) {
    query.set('minPricePaise', String(Math.round(Number(params.minPrice) * 100)));
  }
  if (params.maxPrice && Number(params.maxPrice) >= 0) {
    query.set('maxPricePaise', String(Math.round(Number(params.maxPrice) * 100)));
  }
  query.set('pageSize', '50');
  let items: Product[] = [];
  let category: Category | undefined;
  let error = '';
  try {
    const response = await fetch(`${api}/api/v1/products?${query}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Catalogue service returned ${response.status}.`);
    items = ((await response.json()) as { items: Product[] }).items;
    if (params.categoryId) {
      const cats = await fetch(`${api}/api/v1/categories`, { cache: 'no-store' });
      category = ((await cats.json()) as Category[]).find((x) => x.id === params.categoryId);
    }
  } catch (cause) {
    error = cause instanceof Error ? cause.message : 'Products could not be loaded.';
  }
  const title = category?.name ?? (params.q ? `Results for “${params.q}”` : 'All products');
  return (
    <main className="wrap section">
      <Link href="/">← PK Groceries</Link>
      <div className="sectionhead" style={{ marginTop: 24 }}>
        <div>
          <h2>{title}</h2>
          <p className="sub">
            Product and price details are sample data until verified by the store.
          </p>
        </div>
        <form action="/search" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {params.categoryId && <input type="hidden" name="categoryId" value={params.categoryId} />}
          <input
            className="search"
            name="q"
            defaultValue={params.q}
            placeholder="Search products or SKU…"
            aria-label="Search products"
          />
          <input
            name="minPrice"
            type="number"
            min="0"
            defaultValue={params.minPrice}
            placeholder="Min ₹"
            aria-label="Minimum price in rupees"
            style={{ width: 90 }}
          />
          <input
            name="maxPrice"
            type="number"
            min="0"
            defaultValue={params.maxPrice}
            placeholder="Max ₹"
            aria-label="Maximum price in rupees"
            style={{ width: 90 }}
          />
          <select name="sort" defaultValue={params.sort ?? ''} aria-label="Sort products">
            <option value="">Name (A–Z)</option>
            <option value="popular">Popular</option>
            <option value="featured">Featured</option>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input
              type="checkbox"
              name="inStock"
              value="true"
              defaultChecked={params.inStock === 'true'}
            />{' '}
            In stock
          </label>
          <button type="submit">Apply</button>
          <Link href="/search" style={{ alignSelf: 'center', fontSize: 14 }}>
            Clear filters
          </Link>
          <select name="sort" defaultValue={params.sort ?? 'name'} aria-label="Sort products">
            <option value="name">Name (A–Z)</option>
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="newest">Newest</option>
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="checkbox"
              name="inStock"
              value="true"
              defaultChecked={params.inStock === 'true'}
            />{' '}
            In stock only
          </label>
          <button type="submit">Apply</button>
        </form>
      </div>
      {error && (
        <p role="status" className="apierror">
          {error}
        </p>
      )}
      {items.some((p) => p.isDemo) && (
        <p className="demo">
          Demo products and prices are illustrative. Stock is zero until confirmed by the store.
        </p>
      )}
      {items.length === 0 && !error && <p>No matching products found.</p>}
      <div className="products">
        {items.map((p) => (
          <article className="product" key={p.id}>
            <ProductThumbnail name={p.name} imageUrl={p.imageUrl} images={p.images} apiBase={api} />
            <h3>
              <Link href={`/products/${p.slug}`}>{p.name}</Link>
            </h3>
            <small>
              {p.unitLabel} · {p.stockQty > 0 ? 'Stock requires store confirmation' : 'Unavailable'}
            </small>
            <div className="price">₹{(p.pricePaise / 100).toFixed(2)}</div>
          </article>
        ))}
      </div>
    </main>
  );
}
