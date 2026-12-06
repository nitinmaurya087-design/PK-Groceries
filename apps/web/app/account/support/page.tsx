'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest, customerSession } from '@/lib/api';

type LoyaltyData = {
  balance: number;
  transactions: Array<{ id: string; points: number; reason: string; createdAt: string }>;
};

type Ticket = {
  id: string;
  subject: string;
  message: string;
  status: string;
  staffNotes: string | null;
  createdAt: string;
};

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};

export default function CustomerSupportPage() {
  const [loyalty, setLoyalty] = useState<LoyaltyData | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    const ok = await customerSession();
    if (!ok) {
      window.location.replace('/login');
      return;
    }
    const [loyaltyRes, ticketRows, notificationRows] = await Promise.all([
      apiRequest<LoyaltyData>('/v1/crm/loyalty', {}, true),
      apiRequest<Ticket[]>('/v1/crm/tickets', {}, true),
      apiRequest<NotificationItem[]>('/v1/notifications', {}, true),
    ]);
    setLoyalty(loyaltyRes);
    setTickets(ticketRows);
    setNotifications(notificationRows);
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load account activity.'))
      .finally(() => setLoading(false));
  }, []);

  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest(
        '/v1/crm/tickets',
        { method: 'POST', body: JSON.stringify({ subject, message }) },
        true,
      );
      setSubject('');
      setMessage('');
      await load();
      setNotice('Support ticket submitted.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit ticket.');
    }
  }

  async function markRead(id: string) {
    try {
      await apiRequest(`/v1/notifications/${id}/read`, { method: 'PATCH' }, true);
      setNotifications((curr) =>
        curr.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)),
      );
    } catch {
      // ignore transient mark-read failure
    }
  }

  return (
    <main className="wrap section">
      <Link href="/account">← Account</Link>
      <h1 style={{ marginTop: 20 }}>Loyalty, notifications &amp; support</h1>
      {error && (
        <p role="alert" className="apierror">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <section className="panel" style={{ marginTop: 16 }}>
            <h2>Loyalty balance: {loyalty?.balance ?? 0} points</h2>
            {loyalty?.transactions.length ? (
              loyalty.transactions.map((t) => (
                <p key={t.id}>
                  {t.points > 0 ? `+${t.points}` : t.points} pts · {t.reason} (
                  {new Date(t.createdAt).toLocaleDateString()})
                </p>
              ))
            ) : (
              <p>No loyalty transactions yet.</p>
            )}
          </section>

          <section className="panel" style={{ marginTop: 16 }}>
            <h2>Notifications</h2>
            {notifications.length === 0 ? (
              <p>No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div key={n.id} style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>
                  <strong>{n.title}</strong> {!n.readAt && <span>(New)</span>}
                  <p>{n.body}</p>
                  {!n.readAt && (
                    <button type="button" onClick={() => markRead(n.id)}>
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </section>

          <section className="panel" style={{ marginTop: 16 }}>
            <h2>Submit support ticket</h2>
            <form onSubmit={submitTicket} style={{ display: 'grid', gap: 10, maxWidth: 460 }}>
              <input
                aria-label="Subject"
                required
                minLength={3}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
              />
              <textarea
                aria-label="Message"
                required
                minLength={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your question or issue"
              />
              <button type="submit">Submit ticket</button>
            </form>
            <h3 style={{ marginTop: 18 }}>Your tickets</h3>
            {tickets.length === 0 ? (
              <p>No support tickets submitted.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>
                  <strong>
                    {t.subject} · {t.status}
                  </strong>
                  <p>{t.message}</p>
                  {t.staffNotes && <small>Store reply: {t.staffNotes}</small>}
                </div>
              ))
            )}
          </section>
          <section className="panel" style={{ marginTop: 18 }}>
            <h2>Help Center &amp; FAQs</h2>
            <p className="hint">
              Direct store support: <a href="tel:+918317010462">+91 8317010462</a> ·{' '}
              <a href="mailto:nitinmaurya087@gmail.com">nitinmaurya087@gmail.com</a> ·{' '}
              <Link href="/policies">Store policies</Link>
            </p>
            <dl style={{ display: 'grid', gap: 10, marginTop: 12 }}>
              <div>
                <dt>
                  <strong>How do I reorder previous groceries?</strong>
                </dt>
                <dd>
                  Open <Link href="/orders">Orders</Link> or <Link href="/lists">Saved Lists</Link>{' '}
                  to add available items to your cart with live price and stock checks.
                </dd>
              </div>
              <div>
                <dt>
                  <strong>When can I cancel an order?</strong>
                </dt>
                <dd>
                  Orders can be cancelled before dispatch from your order detail page; eligible
                  refunds are tracked on the same order record.
                </dd>
              </div>
              <div>
                <dt>
                  <strong>How do I download my invoice?</strong>
                </dt>
                <dd>
                  Open any order in <Link href="/orders">Orders</Link> and click Download Invoice
                  (NON-GST).
                </dd>
              </div>
            </dl>
          </section>
        </>
      )}
    </main>
  );
}
