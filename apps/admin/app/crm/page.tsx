'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest } from '@/lib/api';

type CustomerSummary = {
  id: string;
  name: string;
  email: string;
  phone: string;
  orderCount: number;
  totalSpentPaise: number;
  loyaltyPoints: number;
  ticketCount: number;
  segment: string;
};

type Ticket = {
  id: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  staffNotes: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string; phone: string };
};

export default function CrmPage() {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [customerRows, ticketRows] = await Promise.all([
      adminRequest<CustomerSummary[]>('/v1/admin/crm/customers'),
      adminRequest<Ticket[]>('/v1/admin/crm/tickets'),
    ]);
    setCustomers(customerRows);
    setTickets(ticketRows);
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : 'CRM data could not load.'))
      .finally(() => setLoading(false));
  }, []);

  async function adjustLoyalty(event: FormEvent<HTMLFormElement>, customerId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest(`/v1/admin/crm/customers/${customerId}/loyalty`, {
        method: 'POST',
        body: JSON.stringify({
          points: Number(form.get('points')),
          reason: String(form.get('reason')),
        }),
      });
      await load();
      setNotice('Loyalty points updated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Loyalty adjustment failed.');
    } finally {
      setBusy(false);
    }
  }

  async function updateTicket(ticketId: string, status: Ticket['status']) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest(`/v1/admin/crm/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
      setNotice('Support ticket updated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Support ticket update failed.');
    } finally {
      setBusy(false);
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
          <Link href="/purchases">Suppliers & purchases</Link>
          <Link href="/orders">Orders</Link>
          <Link href="/pos">Point of sale</Link>
          <Link href="/reports">Sales reports</Link>
          <Link className="active" href="/crm">
            CRM & loyalty
          </Link>
          <Link href="/coupons">Coupons</Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>CRM & loyalty</h1>
          <span className="tag">Customers & support</span>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {loading ? (
          <section className="panel">
            <p>Loading customers and support tickets…</p>
          </section>
        ) : (
          <>
            <section className="panel">
              <h2>Customers & loyalty</h2>
              {customers.length === 0 ? (
                <p>No registered customers yet.</p>
              ) : (
                customers.map((c) => (
                  <article className="admin-product" key={c.id}>
                    <div>
                      <strong>
                        {c.name} · {c.segment}
                      </strong>
                      <small>
                        {c.phone} · {c.email} · Orders: {c.orderCount} · Spent: ₹
                        {(c.totalSpentPaise / 100).toFixed(2)} · Loyalty: {c.loyaltyPoints} pts
                      </small>
                      <form className="stock-form" onSubmit={(e) => adjustLoyalty(e, c.id)}>
                        <input
                          aria-label="Loyalty points change"
                          name="points"
                          type="number"
                          required
                          placeholder="+/- points"
                        />
                        <input
                          aria-label="Loyalty reason"
                          name="reason"
                          minLength={3}
                          required
                          placeholder="Reason"
                        />
                        <button disabled={busy}>Adjust points</button>
                      </form>
                    </div>
                  </article>
                ))
              )}
            </section>
            <section className="panel">
              <h2>Support tickets</h2>
              {tickets.length === 0 ? (
                <p>No support tickets submitted.</p>
              ) : (
                tickets.map((t) => (
                  <article className="admin-product" key={t.id}>
                    <div>
                      <strong>
                        {t.subject} · {t.status}
                      </strong>
                      <small>
                        {t.user.name} ({t.user.phone}) · {new Date(t.createdAt).toLocaleString()}
                      </small>
                      <p>{t.message}</p>
                    </div>
                    <div className="stock-form">
                      {t.status !== 'IN_PROGRESS' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => updateTicket(t.id, 'IN_PROGRESS')}
                        >
                          Mark in progress
                        </button>
                      )}
                      {t.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => updateTicket(t.id, 'RESOLVED')}
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
