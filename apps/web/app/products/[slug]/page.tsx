import type { Metadata } from 'next';
import Link from 'next/link';
import { AddToCart } from '@/components/add-to-cart';
import { ProductReviewsAndLists } from '@/components/product-reviews-and-lists';
type Product = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  unitLabel: string;
  pricePaise: number;
  comparePaise: number | null;
  stockQty: number;
  imageUrl: string | null;
  isDemo: boolean;
  category: { name: string; slug: string };
  variants?: Array<{ id: string; name: string; sku: string; pricePaise: number; stockQty: number }>;
  images?: Array<{ id: string; url: string; altText: string | null; isPrimary: boolean }>;
};
const api = process.env.API_URL ?? 'http://localhost:4000';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await fetch(`${api}/api/v1/products/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return { title: 'Product' };
    const product = (await res.json()) as Product | null;
    if (!product) return { title: 'Product not found' };
    return {
      title: product.name,
      description:
        product.description ?? `${product.name} (${product.unitLabel}) at PK Groceries, Amethi.`,
      alternates: { canonical: `/products/${product.slug}` },
      openGraph: {
        title: product.name,
        description: product.description ?? `${product.name} (${product.unitLabel})`,
      },
      twitter: {
        card: 'summary',
        title: product.name,
        description: product.description ?? `${product.name} (${product.unitLabel})`,
      },
    };
  } catch {
    return { title: 'Product' };
  }
}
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
        <div className="product-art" style={{ height: 340, fontSize: 110, overflow: 'hidden' }}>
          {product.images?.[0]?.url || product.imageUrl ? (
            <img
              src={
                (product.images?.[0]?.url ?? product.imageUrl ?? '').startsWith('/api')
                  ? `${api}${product.images?.[0]?.url ?? product.imageUrl}`
                  : (product.images?.[0]?.url ?? product.imageUrl ?? '')
              }
              alt={product.images?.[0]?.altText ?? product.name}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <span aria-hidden="true">🥬</span>
          )}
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
          <AddToCart
            productId={product.id}
            stockQty={product.stockQty}
            isDemo={product.isDemo}
            variants={product.variants ?? []}
          />
          {product.images && product.images.length > 1 && (
            <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              {product.images.map((img) => (
                <img
                  key={img.id}
                  src={img.url.startsWith('/api') ? `${api}${img.url}` : img.url}
                  alt={img.altText ?? product.name}
                  loading="lazy"
                  style={{
                    width: 64,
                    height: 64,
                    objectFit: 'cover',
                    borderRadius: 8,
                    border: '1px solid #d1d5db',
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <ProductReviewsAndLists productId={product.id} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: '/' },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: product.category.name,
                  item: '/categories',
                },
                { '@type': 'ListItem', position: 3, name: product.name },
              ],
            },
            {
              '@context': 'https://schema.org',
              '@type': 'Product',
              name: product.name,
              description: product.description ?? undefined,
              offers: {
                '@type': 'Offer',
                priceCurrency: 'INR',
                price: (product.pricePaise / 100).toFixed(2),
                availability:
                  product.stockQty > 0 && !product.isDemo
                    ? 'https://schema.org/InStock'
                    : 'https://schema.org/OutOfStock',
              },
            },
          ]),
        }}
      />
    </main>
  );
}
