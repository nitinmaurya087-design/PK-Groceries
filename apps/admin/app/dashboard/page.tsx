'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export default function Dashboard() {
  const [state, setState] = useState('Checking API…');
  const [days, setDays] = useState('1');
  const [metrics, setMetrics] = useState<{
    ordersToday: number;
    activeProducts: number;
    customers: number;
    lowStockProducts: number;
    verifiedPaidSalesTodayPaise: number;
    averageOrderValuePaise?: number;
    recentOrders?: Array<{
      id: string;
      orderNumber: string;
      status: string;
      channel: string;
      totalPaise: number;
    }>;
    bestSellingProducts?: Array<{
      productId: string;
      productName: string;
      quantitySold: number;
      revenuePaise: number;
    }>;
    onlineVsPos?: Record<string, { orders: number; salesPaise: number }>;
  } | null>(null);
  function loadDashboard(selectedDays: string) {
    fetch(`${api}/api/v1/admin/dashboard?days=${selectedDays}`, {
      credentials: 'include',
      cache: 'no-store',
    })
      .then(async (response) => {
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
  }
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
            loadDashboard(days);
          })
          .catch(() => setState('API unavailable. Start the API and database to load store data.'));
      });
  }, [days]);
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
          <Link href="/crm">CRM & loyalty</Link>
          <Link href="/coupons">Coupons</Link>
          <Link href="/staff">Staff & audit</Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Store overview</h1>
          <div className="stock-form">
            <select aria-label="Date range" value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="1">Today</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
            <span className="tag">Foundation view</span>
          </div>
        </header>
        <section className="grid">
          <article className="card">
            <small>Orders</small>
            <strong>{metrics?.ordersToday ?? '—'}</strong>
            <small>Placed in selected period</small>
          </article>
          <article className="card">
            <small>Low stock alerts</small>
            <strong>{metrics?.lowStockProducts ?? '—'}</strong>
            <small>Verified products below threshold</small>
          </article>
          <article className="card">
            <small>Verified paid sales</small>
            <strong>
              {metrics ? `₹${(metrics.verifiedPaidSalesTodayPaise / 100).toFixed(2)}` : '—'}
            </strong>
            <small>
              Avg order:{' '}
              {metrics?.averageOrderValuePaise !== undefined
                ? `₹${(metrics.averageOrderValuePaise / 100).toFixed(2)}`
                : '—'}
            </small>
          </article>
        </section>
        <section className="panel">
          <strong>Live store counts</strong>
          <p>
            Active products: {metrics?.activeProducts ?? '—'} · Customers:{' '}
            {metrics?.customers ?? '—'} · Online:{' '}
            {metrics?.onlineVsPos?.ONLINE
              ? `${metrics.onlineVsPos.ONLINE.orders} (₹${(metrics.onlineVsPos.ONLINE.salesPaise / 100).toFixed(2)})`
              : '0'}{' '}
            · POS:{' '}
            {metrics?.onlineVsPos?.POS
              ? `${metrics.onlineVsPos.POS.orders} (₹${(metrics.onlineVsPos.POS.salesPaise / 100).toFixed(2)})`
              : '0'}
          </p>
          <strong>System status</strong>
          <p>{state}</p>
        </section>
        {metrics?.bestSellingProducts && metrics.bestSellingProducts.length > 0 && (
          <section className="panel">
            <h2>Best-selling products</h2>
            {metrics.bestSellingProducts.map((p) => (
              <p key={p.productId}>
                <strong>{p.productName}</strong> · {p.quantitySold} sold · ₹
                {(p.revenuePaise / 100).toFixed(2)}
              </p>
            ))}
          </section>
        )}
        {metrics?.recentOrders && metrics.recentOrders.length > 0 && (
          <section className="panel">
            <h2>Recent orders</h2>
            {metrics.recentOrders.map((o) => (
              <p key={o.id}>
                <strong>{o.orderNumber}</strong> · {o.channel} · {o.status} · ₹
                {(o.totalPaise / 100).toFixed(2)}
              </p>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
