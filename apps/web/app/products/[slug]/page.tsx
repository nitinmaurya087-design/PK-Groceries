import Link from 'next/link';
import { AddToCart } from '@/components/add-to-cart';
type Product = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  unitLabel: string;
  pricePaise: number;
  comparePaise: number | null;
  stockQty: number;
  isDemo: boolean;
  category: { name: string; slug: string };
};
const api = process.env.API_URL ?? 'http://localhost:4000';
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let product: Product | null = null;
  let error = '';
  try {
    const response = await fetch(`${api}/api/v1/products/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (response.status === 404)
      return (
        <main className="wrap section">
          <Link href="/search">← Products</Link>
          <h1>Product not found</h1>
        </main>
      );
    if (!response.ok) throw new Error(`Catalogue service returned ${response.status}.`);
    product = (await response.json()) as Product;
  } catch (cause) {
    error = cause instanceof Error ? cause.message : 'Product could not be loaded.';
  }
  if (!product)
    return (
      <main className="wrap section">
        <Link href="/search">← Products</Link>
        <p role="status" className="apierror">
          {error}
        </p>
      </main>
    );
  return (
    <main className="wrap section">
      <Link href="/search">← Products</Link>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(250px,1fr) minmax(280px,1fr)',
          gap: 32,
          marginTop: 24,
        }}
      >
        <div className="product-art" style={{ height: 340, fontSize: 110 }} aria-hidden="true">
          🥬
        </div>
        <div>
          <p className="eyebrow" style={{ color: '#18683c' }}>
            {product.category.name}
          </p>
          <h1>{product.name}</h1>
          <p className="sub">
            {product.description ?? 'Ask the store about product details and current availability.'}
          </p>
          <p>
            <strong>{product.unitLabel}</strong>
          </p>
          <h2>₹{(product.pricePaise / 100).toFixed(2)}</h2>
          {product.isDemo && (
            <p className="demo">Demo product: price and product details are illustrative.</p>
          )}
          <AddToCart productId={product.id} stockQty={product.stockQty} isDemo={product.isDemo} />
        </div>
      </div>
    </main>
  );
}
