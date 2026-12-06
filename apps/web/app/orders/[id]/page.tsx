'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  totalPaise: number;
  deliveryPaise: number;
  items: Array<{ id: string; productName: string; quantity: number; lineTotalPaise: number }>;
  events: Array<{ id: string; status: string; note: string | null; createdAt: string }>;
};
export default function OrderDetail() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    apiRequest<Order>(`/v1/orders/${encodeURIComponent(params.id)}`, {}, true)
      .then((value) => {
        if (!value) {
          setError('Order not found.');
          return;
        }
        setOrder(value);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Order status could not be loaded.'));
  }, [params.id]);
  return (
    <main className="wrap section">
      <Link href="/orders">← Your orders</Link>
      {error && (
        <p className="apierror" role="alert">
          {error}
        </p>
      )}
      {!order && !error && <p>Loading order status…</p>}
      {order && (
        <>
          <h1 style={{ marginTop: 24 }}>Order {order.orderNumber}</h1>
          <p className="demo">
            Payment status: {order.paymentStatus}. No payment is marked successful until staff
            verify it.
          </p>
          <section className="panel">
            <h2>Status: {order.status.replaceAll('_', ' ')}</h2>
            <h3>Items</h3>
            {order.items.map((item) => (
              <p key={item.id}>
                {item.productName} × {item.quantity}{' '}
                <strong>₹{(item.lineTotalPaise / 100).toFixed(2)}</strong>
              </p>
            ))}
            <p>Delivery: ₹{(order.deliveryPaise / 100).toFixed(2)}</p>
            <p>
              Total: <strong>₹{(order.totalPaise / 100).toFixed(2)}</strong>
            </p>
            <p style={{ marginTop: 10 }}>
              <a
                href={`${API}/api/v1/orders/${encodeURIComponent(order.id)}/invoice.pdf`}
                target="_blank"
                rel="noreferrer"
              >
                Download invoice (PDF)
              </a>
            </p>
          </section>
          <section className="panel" style={{ marginTop: 14 }}>
            <h2>Order updates</h2>
            {order.events.map((event) => (
              <p key={event.id}>
                {event.status.replaceAll('_', ' ')} ·{' '}
                {new Date(event.createdAt).toLocaleString('en-IN')}
                <br />
                <small>{event.note}</small>
              </p>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
