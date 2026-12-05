'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest, adminToken } from '@/lib/api';
type Channel = { orders: number; salesPaise: number };
type Report = { from: string; to: string; channels: { ONLINE: Channel; POS: Channel } };
export default function ReportsPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!adminToken()) {
      window.location.replace('/login');
      return;
    }
    adminRequest<Report>('/v1/admin/reports/sales')
      .then(setReport)
      .catch((e) => setError(e instanceof Error ? e.message : 'Sales report could not load.'));
  }, []);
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
          <Link href="/orders">Orders</Link>
          <Link href="/pos">Point of sale</Link>
          <Link href="/settings">Delivery settings</Link>
          <Link className="active" href="/reports">
            Sales reports
          </Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Sales by channel</h1>
          <span className="tag">Verified paid orders only</span>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {!report && !error && <p>Loading report…</p>}
        {report && (
          <>
            <p className="hint">
              Period: {new Date(report.from).toLocaleString('en-IN')} –{' '}
              {new Date(report.to).toLocaleString('en-IN')}
            </p>
            <section className="grid">
              <article className="card">
                <small>Online</small>
                <strong>₹{(report.channels.ONLINE.salesPaise / 100).toFixed(2)}</strong>
                <small>{report.channels.ONLINE.orders} verified paid orders</small>
              </article>
              <article className="card">
                <small>Physical store POS</small>
                <strong>₹{(report.channels.POS.salesPaise / 100).toFixed(2)}</strong>
                <small>{report.channels.POS.orders} recorded cash sales</small>
              </article>
            </section>
            <section className="panel">
              <p>Pending and failed payments are excluded from paid sales.</p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
