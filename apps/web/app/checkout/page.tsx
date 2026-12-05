import Link from 'next/link';
import { CheckoutForm } from '@/components/checkout-form';
export default function CheckoutPage() {
  return (
    <main className="wrap section">
      <Link href="/cart">← Your cart</Link>
      <h1 style={{ marginTop: 24 }}>Checkout</h1>
      <CheckoutForm />
    </main>
  );
}
