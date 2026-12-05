'use client';
import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest, adminToken } from '@/lib/api';
type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  totalPaise: number;
  createdAt: string;
  user: { name: string; phone: string };
  items: Array<{ id: string; productName: string; quantity: number }>;
  address: { line1: string; locality: string; city: string; postalCode: string } | null;
};
const nextStatuses: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PACKING', 'CANCELLED'],
  PACKING: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  READY_FOR_PICKUP: ['DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};
export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [next, setNext] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  async function load() {
    setOrders(await adminRequest<Order[]>('/v1/admin/orders'));
  }
  useEffect(() => {
    if (!adminToken()) {
      window.location.replace('/login');
      return;
    }
    load().catch((e) => setError(e instanceof Error ? e.message : 'Orders could not load.'));
  }, []);
  async function verify(id: string, status: 'PAID' | 'FAILED') {
    const note = notes[id]?.trim();
    if (!note) {
      setError('Add a payment reference or a short note about the evidence reviewed.');
      return;
    }
    setBusy(id);
    setError('');
    try {
      await adminRequest(`/v1/admin/orders/${id}/payment`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note }),
      });
      await load();
      setMessage(`Payment review saved as ${status}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment review could not be saved.');
    } finally {
      setBusy('');
    }
  }
  async function updateStatus(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const status = next[id];
    if (!status) return;
    setBusy(id);
    setError('');
    try {
      await adminRequest(`/v1/admin/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note: notes[id] || undefined }),
      });
      await load();
      setMessage(`Order status changed to ${status.replaceAll('_', ' ')}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Order status could not be changed.');
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <span className="mark">PK</span> PK Groceries
        </div>
        <nav>
          <Link href="/dashboard">Overview</Link>
          <Link href="/products">Products & categories</Link>
          <Link href="/inventory">Inventory</Link>
          <Link className="active" href="/orders">
            Orders
          </Link>
          <Link href="/pos">Point of sale</Link>
          <Link href="/reports">Sales reports</Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Orders</h1>
          <span className="tag">Manual payment review</span>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {message && <p role="status">{message}</p>}
        {orders.length === 0 && !error ? (
          <section className="panel">No orders have been placed.</section>
        ) : (
          orders.map((order) => (
            <section className="panel order-card" key={order.id}>
              <div className="order-head">
                <div>
                  <strong>{order.orderNumber}</strong>
                  <small>
                    {new Date(order.createdAt).toLocaleString('en-IN')} · {order.user.name} ·{' '}
                    {order.user.phone}
                  </small>
                </div>
                <span className="tag">{order.status.replaceAll('_', ' ')}</span>
              </div>
              <p>
                {order.address
                  ? `${order.address.line1}, ${order.address.locality}, ${order.address.city} ${order.address.postalCode}`
                  : 'Pay at store pickup'}{' '}
                · ₹{(order.totalPaise / 100).toFixed(2)} ·{' '}
                {order.paymentMethod.replaceAll('_', ' ')}
              </p>
              <ul>
                {order.items.map((item) => (
                  <li key={item.id}>
                    {item.productName} × {item.quantity}
                  </li>
                ))}
              </ul>
              <p>
                Payment: <strong>{order.paymentStatus}</strong>
              </p>
              {order.paymentStatus === 'PENDING' && (
                <div className="review">
                  <input
                    value={notes[order.id] ?? ''}
                    onChange={(e) => setNotes({ ...notes, [order.id]: e.target.value })}
                    placeholder="Record reference or evidence reviewed"
                  />
                  <button disabled={busy === order.id} onClick={() => verify(order.id, 'PAID')}>
                    Mark verified
                  </button>
                  <button
                    disabled={busy === order.id}
                    className="secondary"
                    onClick={() => verify(order.id, 'FAILED')}
                  >
                    Mark not received
                  </button>
                </div>
              )}
              {(nextStatuses[order.status] ?? []).length > 0 && (
                <form className="review" onSubmit={(e) => updateStatus(e, order.id)}>
                  <select
                    required
                    value={next[order.id] ?? ''}
                    onChange={(e) => setNext({ ...next, [order.id]: e.target.value })}
                  >
                    <option value="">Choose next status</option>
                    {nextStatuses[order.status]?.map((status) => (
                      <option key={status} value={status}>
                        {status.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </select>
                  <button disabled={busy === order.id || !next[order.id]}>Save status</button>
                </form>
              )}
            </section>
          ))
        )}
      </main>
    </div>
  );
}
