'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest } from '@/lib/api';

type StaffMember = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'ADMIN' | 'STAFF';
  isActive: boolean;
  createdAt: string;
};

type AuditEntry = {
  id: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
};

type OutboxEntry = {
  id: string;
  channel: string;
  eventType: string;
  title: string;
  status: string;
  lastError: string | null;
  createdAt: string;
};

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [outbox, setOutbox] = useState<OutboxEntry[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'STAFF' | 'ADMIN'>('STAFF');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [staffRows, auditRows, outboxRows] = await Promise.all([
      adminRequest<StaffMember[]>('/v1/admin/staff').catch(() => []),
      adminRequest<AuditEntry[]>('/v1/admin/audit-logs'),
      adminRequest<OutboxEntry[]>('/v1/admin/notifications/outbox'),
    ]);
    setStaff(staffRows);
    setAuditLogs(auditRows.slice(0, 30));
    setOutbox(outboxRows.slice(0, 30));
  }

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Staff data could not load.'));
  }, []);

  async function createStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest('/v1/admin/staff', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, password, role }),
      });
      setName('');
      setEmail('');
      setPhone('');
      setPassword('');
      await load();
      setNotice('Staff account created.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create staff account.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(member: StaffMember) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminRequest(`/v1/admin/staff/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      await load();
      setNotice(member.isActive ? 'Staff account deactivated.' : 'Staff account activated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update staff account.');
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
          <Link href="/crm">CRM & loyalty</Link>
          <Link href="/coupons">Coupons</Link>
          <Link className="active" href="/staff">
            Staff & audit
          </Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Staff, audit &amp; notifications</h1>
          <span className="tag">Access control</span>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        <section className="panel">
          <h2>Add staff account (Admin only)</h2>
          <form className="stock-form" onSubmit={createStaff}>
            <input
              aria-label="Staff name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
            />
            <input
              aria-label="Staff email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
            />
            <input
              aria-label="Staff phone"
              required
              minLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone"
            />
            <input
              aria-label="Staff password"
              type="password"
              required
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (12+ chars)"
            />
            <select
              aria-label="Staff role"
              value={role}
              onChange={(e) => setRole(e.target.value as 'STAFF' | 'ADMIN')}
            >
              <option value="STAFF">STAFF</option>
              <option value="ADMIN">ADMIN</option>
            </select>
            <button disabled={busy}>Create staff</button>
          </form>
          {staff.map((m) => (
            <article className="admin-product" key={m.id}>
              <div>
                <strong>
                  {m.name} · {m.role} · {m.isActive ? 'Active' : 'Inactive'}
                </strong>
                <small>
                  {m.email} · {m.phone}
                </small>
              </div>
              <button type="button" disabled={busy} onClick={() => toggleActive(m)}>
                {m.isActive ? 'Deactivate' : 'Activate'}
              </button>
            </article>
          ))}
        </section>
        <section className="panel">
          <h2>Audit log</h2>
          {auditLogs.length === 0 ? (
            <p>No audit entries recorded yet.</p>
          ) : (
            auditLogs.map((a) => (
              <p key={a.id}>
                <strong>{a.action}</strong> · {a.entityType} {a.entityId ?? ''} ·{' '}
                {new Date(a.createdAt).toLocaleString()}
              </p>
            ))
          )}
        </section>
        <section className="panel">
          <h2>Notification outbox</h2>
          {outbox.length === 0 ? (
            <p>No notification events queued yet.</p>
          ) : (
            outbox.map((n) => (
              <p key={n.id}>
                <strong>
                  [{n.channel}] {n.title}
                </strong>{' '}
                · {n.status}
                {n.lastError ? ` (${n.lastError})` : ''}
              </p>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
