import Link from 'next/link';
const api = process.env.API_URL ?? 'http://localhost:4000';
type Category = { id: string; name: string; slug: string; isDemo: boolean };
export default async function CategoriesPage() {
  let items: Category[] = [];
  let error = '';
  try {
    const response = await fetch(`${api}/api/v1/categories`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Catalogue service returned ${response.status}.`);
    items = (await response.json()) as Category[];
  } catch (cause) {
    error = cause instanceof Error ? cause.message : 'Categories could not be loaded.';
  }
  return (
    <main className="wrap section">
      <Link href="/">← PK Groceries</Link>
      <div className="sectionhead" style={{ marginTop: 24 }}>
        <div>
          <h2>Shop by aisle</h2>
          <p className="sub">Everyday essentials for your home.</p>
        </div>
      </div>
      {error && (
        <p role="status" className="apierror">
          {error}
        </p>
      )}
      <div className="cats">
        {items.map((category) => (
          <Link className="cat" key={category.id} href={`/search?categoryId=${category.id}`}>
            ✳ &nbsp;{category.name}
            {category.isDemo && <span>Demo category</span>}
          </Link>
        ))}
      </div>
    </main>
  );
}
