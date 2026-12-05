'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest, customerSession } from '@/lib/api';
import { useRouter } from 'next/navigation';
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
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const router = useRouter();
  async function orderAction(id: string, action: 'cancel' | 'reorder') {
    setBusy(id);
    setNotice('');
    setError('');
    try {
      const result = await apiRequest<{ added?: string[]; unavailable?: string[] }>(
        `/v1/orders/${id}/${action}`,
        { method: 'POST' },
        true,
      );
      if (action === 'reorder') {
        setNotice(
          `Added ${result.added?.length ?? 0} available item(s) to your cart${result.unavailable?.length ? `. Unavailable: ${result.unavailable.join(', ')}` : '.'}`,
        );
        router.push('/cart');
      } else {
        setNotice('Order cancelled. Eligible stock has been returned.');
        const next = await apiRequest<Order[]>('/v1/orders', {}, true);
        setOrders(next);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Order action failed.');
    } finally {
      setBusy('');
    }
  }
  useEffect(() => {
    void customerSession().then((signedIn) => {
      if (!signedIn) return;
      setAuthenticated(true);
      return apiRequest<Order[]>('/v1/orders', {}, true)
        .then(setOrders)
        .catch((e) => setError(e instanceof Error ? e.message : 'Orders could not be loaded.'));
    });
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
      {notice && <p role="status">{notice}</p>}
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
          <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            {(order.status === 'PENDING' || order.status === 'CONFIRMED') &&
              order.paymentStatus !== 'PAID' && (
                <button
                  disabled={busy === order.id}
                  onClick={() => orderAction(order.id, 'cancel')}
                >
                  {busy === order.id ? 'Working…' : 'Cancel order'}
                </button>
              )}
            <button disabled={busy === order.id} onClick={() => orderAction(order.id, 'reorder')}>
              {busy === order.id ? 'Working…' : 'Reorder available items'}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
