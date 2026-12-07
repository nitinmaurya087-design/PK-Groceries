'use client';
import { FormEvent, useEffect, useState } from 'react';
import { adminRequest } from '@/lib/api';
import { AdminShell } from '@/components/AdminShell';
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
type OrderRefund = {
  id: string;
  amountPaise: number;
  reason: string;
  method: string;
  restockItems: boolean;
  createdAt: string;
};
type OrderEvent = {
  id: string;
  status: string;
  note: string | null;
  createdAt: string;
};
type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  channel?: string;
  totalPaise: number;
  createdAt: string;
  user: { name: string; phone: string; email?: string };
  items: Array<{
    id: string;
    productName: string;
    variantName?: string | null;
    quantity: number;
    unitPricePaise?: number;
    lineTotalPaise?: number;
  }>;
  address: { line1: string; locality: string; city: string; postalCode: string } | null;
  refunds?: OrderRefund[];
  events?: OrderEvent[];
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
  const [refundAmountInr, setRefundAmountInr] = useState<Record<string, string>>({});
  const [refundReason, setRefundReason] = useState<Record<string, string>>({});
  const [refundRestock, setRefundRestock] = useState<Record<string, boolean>>({});
  const [confirmRefundId, setConfirmRefundId] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  async function load() {
    setOrders(await adminRequest<Order[]>('/v1/admin/orders'));
  }
  useEffect(() => {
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
  async function submitRefund(order: Order, remainingPaise: number) {
    const rawInr = refundAmountInr[order.id] ?? (remainingPaise / 100).toFixed(2);
    const amountPaise = Math.round(Number(rawInr) * 100);
    const reason = (refundReason[order.id] ?? '').trim();
    if (!Number.isInteger(amountPaise) || amountPaise < 1 || amountPaise > remainingPaise) {
      setError(`Refund amount must be between ₹0.01 and ₹${(remainingPaise / 100).toFixed(2)}.`);
      return;
    }
    if (reason.length < 3) {
      setError('Enter a refund reason of at least 3 characters.');
      return;
    }
    setBusy(order.id);
    setError('');
    setMessage('');
    try {
      await adminRequest(`/v1/admin/orders/${order.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          amountPaise,
          reason,
          restockItems: refundRestock[order.id] ?? true,
        }),
      });
      setConfirmRefundId(null);
      setRefundAmountInr((curr) => ({ ...curr, [order.id]: '' }));
      setRefundReason((curr) => ({ ...curr, [order.id]: '' }));
      await load();
      setMessage(`Refund of ₹${(amountPaise / 100).toFixed(2)} recorded for ${order.orderNumber}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Refund could not be recorded.');
    } finally {
      setBusy('');
    }
  }
  const filteredOrders = orders.filter((order) => {
    if (statusFilter !== 'ALL' && order.status !== statusFilter) return false;
    if (paymentFilter !== 'ALL' && order.paymentStatus !== paymentFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      order.orderNumber.toLowerCase().includes(q) ||
      order.user.name.toLowerCase().includes(q) ||
      order.user.phone.toLowerCase().includes(q)
    );
  });
  return (
    <AdminShell
      active="/orders"
      title={`Orders (${filteredOrders.length})`}
      subtitle="Search, review payments, update fulfillment, issue refunds, and download invoices"
      breadcrumbs={[{ label: 'Orders' }]}
      actions={<span className="tag">Fulfillment, payment &amp; refunds</span>}
    >
      <section className="panel">
        <div className="stock-form">
          <input
            aria-label="Search orders"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order #, customer, phone…"
          />
          <select
            aria-label="Filter by order status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PACKING">Packing</option>
            <option value="READY_FOR_PICKUP">Ready for pickup</option>
            <option value="OUT_FOR_DELIVERY">Out for delivery</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <select
            aria-label="Filter by payment status"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
          >
            <option value="ALL">All payments</option>
            <option value="PENDING">Payment pending</option>
            <option value="PAID">Paid</option>
            <option value="FAILED">Failed</option>
            <option value="REFUNDED">Refunded</option>
          </select>
        </div>
      </section>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {filteredOrders.length === 0 && !error ? (
        <section className="panel">No orders match the current filter.</section>
      ) : (
        filteredOrders.map((order) => (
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
              · ₹{(order.totalPaise / 100).toFixed(2)} · {order.paymentMethod.replaceAll('_', ' ')}
            </p>
            <ul>
              {order.items.map((item) => (
                <li key={item.id}>
                  {item.productName}
                  {item.variantName ? ` (${item.variantName})` : ''} × {item.quantity}
                  {item.lineTotalPaise !== undefined
                    ? ` · ₹${(item.lineTotalPaise / 100).toFixed(2)}`
                    : ''}
                </li>
              ))}
            </ul>
            <p>
              Payment: <strong>{order.paymentStatus}</strong> ·{' '}
              <a
                href={`${api}/api/v1/admin/orders/${encodeURIComponent(order.id)}/invoice.pdf`}
                target="_blank"
                rel="noreferrer"
              >
                Download invoice PDF
              </a>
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
            {(order.refunds?.length ?? 0) > 0 && (
              <div>
                <small>
                  Refunds:{' '}
                  {order
                    .refunds!.map((r) => `₹${(r.amountPaise / 100).toFixed(2)} (${r.reason})`)
                    .join(' · ')}
                </small>
              </div>
            )}
            {(order.events?.length ?? 0) > 0 && (
              <div>
                <small>
                  Timeline:{' '}
                  {order
                    .events!.slice(0, 5)
                    .map(
                      (ev) =>
                        `${ev.status.replaceAll('_', ' ')} (${new Date(ev.createdAt).toLocaleString('en-IN')})${ev.note ? `: ${ev.note}` : ''}`,
                    )
                    .join(' → ')}
                </small>
              </div>
            )}
            {['PAID', 'REFUNDED'].includes(order.paymentStatus) &&
              (() => {
                const refundedPaise = (order.refunds ?? []).reduce(
                  (sum, r) => sum + r.amountPaise,
                  0,
                );
                const remainingPaise = order.totalPaise - refundedPaise;
                if (remainingPaise <= 0) return null;
                const isConfirming = confirmRefundId === order.id;
                return (
                  <div className="review">
                    <input
                      aria-label={`Refund amount INR for ${order.orderNumber}`}
                      type="number"
                      min="0.01"
                      max={(remainingPaise / 100).toFixed(2)}
                      step="0.01"
                      value={refundAmountInr[order.id] ?? (remainingPaise / 100).toFixed(2)}
                      onChange={(e) => {
                        setConfirmRefundId(null);
                        setRefundAmountInr({ ...refundAmountInr, [order.id]: e.target.value });
                      }}
                      placeholder="Refund (INR)"
                    />
                    <input
                      aria-label={`Refund reason for ${order.orderNumber}`}
                      minLength={3}
                      value={refundReason[order.id] ?? ''}
                      onChange={(e) => {
                        setConfirmRefundId(null);
                        setRefundReason({ ...refundReason, [order.id]: e.target.value });
                      }}
                      placeholder="Refund reason"
                    />
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={refundRestock[order.id] ?? true}
                        onChange={(e) =>
                          setRefundRestock({ ...refundRestock, [order.id]: e.target.checked })
                        }
                      />{' '}
                      Restock items
                    </label>
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={busy === order.id}
                          onClick={() => void submitRefund(order, remainingPaise)}
                        >
                          {busy === order.id ? 'Refunding…' : 'Confirm refund'}
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy === order.id}
                          onClick={() => setConfirmRefundId(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy === order.id}
                        onClick={() => {
                          setError('');
                          setConfirmRefundId(order.id);
                        }}
                      >
                        Issue refund
                      </button>
                    )}
                  </div>
                );
              })()}
          </section>
        ))
      )}
    </AdminShell>
  );
}
