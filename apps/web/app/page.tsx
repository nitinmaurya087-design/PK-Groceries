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
type Category = { id: string; name: string; isDemo: boolean };
const api = process.env.API_URL ?? 'http://localhost:4000';
async function getCatalog<T>(path: string): Promise<{ data?: T; error?: string }> {
  try {
    const response = await fetch(`${api}/api/v1/${path}`, { next: { revalidate: 30 } });
    if (!response.ok) return { error: `Catalogue service returned ${response.status}.` };
    return { data: (await response.json()) as T };
  } catch {
    return {
      error:
        'Catalogue service is unavailable. Start the API and database to load live catalogue data.',
    };
  }
}
export default async function Home() {
  const [categories, products] = await Promise.all([
    getCatalog<Category[]>('categories'),
    getCatalog<{ items: Product[] }>('products?pageSize=8'),
  ]);
  return (
    <>
      <div className="topline">
        <div className="wrap">
          <span>Serving Musafirkhana, Amethi · Uttar Pradesh</span>
          <span>Open daily · 6:00 AM – 10:00 PM</span>
        </div>
      </div>
      <header className="nav">
        <div className="wrap navin">
          <Link className="brand" href="/">
            <span className="mark">PK</span>
            <span>PK Groceries</span>
          </Link>
          <form action="/search">
            <input
              aria-label="Search products"
              className="search"
              name="q"
              placeholder="Search atta, rice, snacks…"
            />
          </form>
          <nav className="navlinks">
            <Link href="/categories">Shop</Link>
            <Link href="/search">Products</Link>
            <Link href="/about">Our store</Link>
            <Link href="/account">Account</Link>
            <Link href="/contact">Contact</Link>
          </nav>
          <Link href="/cart" className="status">
            Cart
          </Link>
        </div>
      </header>
      <main className="wrap">
        <section className="hero">
          <div className="hero-card">
            <div className="hero-copy">
              <div className="eyebrow">Good groceries. Close to home.</div>
              <h1>
                Everyday fresh,
                <br />
                right around here.
              </h1>
              <p>
                Your neighbourhood grocery store in Musafirkhana. Browse the catalogue and plan your
                essentials in one easy place.
              </p>
              <a className="cta" href="#products">
                Explore the catalogue&nbsp; →
              </a>
            </div>
          </div>
        </section>
        <section id="categories" className="section">
          <div className="sectionhead">
            <div>
              <h2>Shop by aisle</h2>
              <p className="sub">Everyday staples for your kitchen and home.</p>
            </div>
          </div>
          {categories.error && (
            <p className="apierror" role="status">
              {categories.error}
            </p>
          )}
          <div className="cats">
            {(categories.data ?? []).slice(0, 12).map((cat) => (
              <div className="cat" key={cat.id}>
                ✳ &nbsp;{cat.name}
                {cat.isDemo && <span>Demo category</span>}
              </div>
            ))}
          </div>
        </section>
        <section id="products" className="section">
          <div className="sectionhead">
            <div>
              <h2>Popular picks</h2>
              <p className="sub">Store listings will appear here when configured.</p>
            </div>
            <span className="status">Demo catalogue</span>
          </div>
          {products.error && (
            <p className="apierror" role="status">
              {products.error}
            </p>
          )}
          {products.data?.items.some((p) => p.isDemo) && (
            <p className="demo">
              Demo catalogue: sample product details and prices are illustrative only. Stock is
              unavailable until verified and updated by the store.
            </p>
          )}
          <div className="products">
            {(products.data?.items ?? []).map((product) => (
              <article className="product" key={product.id}>
                <ProductThumbnail
                  name={product.name}
                  imageUrl={product.imageUrl}
                  images={product.images}
                  apiBase={api}
                />
                <h3>
                  <Link href={`/products/${product.slug}`}>{product.name}</Link>
                </h3>
                <small>
                  {product.unitLabel} ·{' '}
                  {!product.isDemo && product.stockQty > 0
                    ? 'Stock requires confirmation'
                    : 'Currently unavailable'}
                </small>
                <div className="price">₹{(product.pricePaise / 100).toFixed(2)}</div>
              </article>
            ))}
          </div>
        </section>
        <section className="section">
          <p className="demo">
            PK Groceries is building its online service. Call the store to confirm current
            availability, prices, and delivery arrangements.
          </p>
        </section>
      </main>
      <footer className="footer">
        <div className="wrap">
          <strong>PK Groceries</strong>
          <span>Musafirkhana, Amethi, Uttar Pradesh</span>
          <span>Open daily, 6:00 AM–10:00 PM · +91 97804 19971</span>
          <span>Owner: Ghanshyam Maurya</span>
        </div>
      </footer>
    </>
  );
}
