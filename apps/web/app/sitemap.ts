import type { MetadataRoute } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = ['', '/categories', '/search', '/about', '/contact', '/policies'].map(
    (path) => ({
      url: `${siteUrl}${path}`,
      lastModified: new Date(),
    }),
  );

  try {
    const res = await fetch(`${apiUrl}/api/v1/products?pageSize=50`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return staticRoutes;
    const data = (await res.json()) as { items?: Array<{ slug: string; updatedAt?: string }> };
    const productRoutes = (data.items ?? []).map((p) => ({
      url: `${siteUrl}/products/${p.slug}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : new Date(),
    }));
    return [...staticRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}
