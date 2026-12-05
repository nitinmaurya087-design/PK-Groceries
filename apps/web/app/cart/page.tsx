import { CustomerCart } from '@/components/customer-cart';
import Link from 'next/link';
export default function CartPage() {
  return (
    <main className="wrap section">
      <Link href="/">← PK Groceries</Link>
      <h1 style={{ marginTop: 24 }}>Your cart</h1>
      <CustomerCart />
    </main>
  );
}
