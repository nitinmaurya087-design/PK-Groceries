import Link from 'next/link';
import { OrderHistory } from '@/components/order-history';
export default function OrdersPage() {
  return (
    <main className="wrap section">
      <Link href="/">← PK Groceries</Link>
      <h1 style={{ marginTop: 24 }}>Your orders</h1>
      <OrderHistory />
    </main>
  );
}
