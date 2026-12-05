'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  totalPaise: number;
  createdAt: string;
};
export function OrderHistory() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  useEffect(() => {
    if (!sessionStorage.getItem('pk-customer-token')) return;
    setAuthenticated(true);
    apiRequest<Order[]>('/v1/orders', {}, true)
      .then(setOrders)
      .catch((e) => setError(e instanceof Error ? e.message : 'Orders could not be loaded.'));
  }, []);
  if (!authenticated)
    return (
      <p>
        Please <Link href="/login">sign in</Link> to see your orders.
      </p>
    );
  if (error)
    return (
      <p role="alert" className="apierror">
        {error}
      </p>
    );
  if (!orders) return <p>Loading your order history…</p>;
  if (!orders.length)
    return (
      <p>
        You have not placed any orders yet. <Link href="/search">Browse the catalogue</Link>.
      </p>
    );
  return (
    <div className="panel">
      {orders.map((order) => (
        <article key={order.id} style={{ borderBottom: '1px solid #e8ece6', padding: '14px 0' }}>
          <strong>{order.orderNumber}</strong>
          <p className="sub">
            {new Date(order.createdAt).toLocaleString('en-IN')} ·{' '}
            {order.status.replaceAll('_', ' ')}
          </p>
          <p>
            Payment: {order.paymentStatus} · ₹{(order.totalPaise / 100).toFixed(2)}
          </p>
          <Link href={`/orders/${order.id}`}>Track order →</Link>
        </article>
      ))}
    </div>
  );
}
