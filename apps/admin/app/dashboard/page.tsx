'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export default function Dashboard() {
  const [state, setState] = useState('Checking API…');
  const [metrics, setMetrics] = useState<{
    ordersToday: number;
    activeProducts: number;
    customers: number;
    lowStockProducts: number;
    verifiedPaidSalesTodayPaise: number;
  } | null>(null);
  useEffect(() => {
    fetch(`${api}/api/v1/auth/me`, { credentials: 'include', cache: 'no-store' })
      .then(async (session) => {
        if (!session.ok) {
          window.location.replace('/login');
          return null;
        }
        const user = await session.json();
        if (user.role !== 'ADMIN' && user.role !== 'STAFF') {
          window.location.replace('/login');
          return null;
        }
        return true;
      })
      .then((signedIn) => {
        if (!signedIn) return;
        fetch(`${api}/api/health/ready`)
          .then(async (r) => {
            if (!r.ok) {
              setState('API is running but the database is not ready');
              return;
            }
            setState('API and database connected');
            const response = await fetch(`${api}/api/v1/admin/dashboard`, {
              credentials: 'include',
              cache: 'no-store',
            });
            if (response.status === 401) {
              window.location.replace('/login');
              return;
            }
            if (response.status === 403) {
              setState('This account does not have dashboard access.');
              return;
            }
            if (response.ok) setMetrics(await response.json());
          })
          .catch(() => setState('API unavailable. Start the API and database to load store data.'));
      });
  }, []);
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <span className="mark">PK</span> PK Groceries
        </div>
        <nav>
          <a className="active" href="/dashboard">
            Overview
          </a>
          <Link href="/products">Products & categories</Link>
          <Link href="/inventory">Inventory</Link>
          <Link href="/purchases">Suppliers & purchases</Link>
          <Link href="/orders">Orders</Link>
          <Link href="/pos">Point of sale</Link>
          <Link href="/reports">Sales reports</Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Store overview</h1>
          <span className="tag">Foundation view</span>
        </header>
        <section className="grid">
          <article className="card">
            <small>Online orders</small>
            <strong>{metrics?.ordersToday ?? '—'}</strong>
            <small>Orders placed today</small>
          </article>
          <article className="card">
            <small>Inventory</small>
            <strong>{metrics?.lowStockProducts ?? '—'}</strong>
            <small>Products at or below 5 units</small>
          </article>
          <article className="card">
            <small>Today’s sales</small>
            <strong>
              {metrics ? `₹${(metrics.verifiedPaidSalesTodayPaise / 100).toFixed(2)}` : '—'}
            </strong>
            <small>Verified paid orders today</small>
          </article>
        </section>
        <section className="panel">
          <strong>Live store counts</strong>
          <p>
            Active products: {metrics?.activeProducts ?? '—'} · Customers:{' '}
            {metrics?.customers ?? '—'}
          </p>
          <strong>System status</strong>
          <p>{state}</p>
          <p>
            Demo catalogue entries are marked as demo and seeded with zero stock. Add and verify
            actual store data before taking orders.
          </p>
        </section>
      </main>
    </div>
  );
}
