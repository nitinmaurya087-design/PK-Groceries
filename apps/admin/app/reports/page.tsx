'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest } from '@/lib/api';

type Channel = { orders: number; salesPaise: number };
type Report = { from: string; to: string; channels: { ONLINE: Channel; POS: Channel } };
type ProductRow = {
  productId: string;
  productName: string;
  sku: string;
  quantitySold: number;
  revenuePaise: number;
};
type RefundRow = {
  id: string;
  amountPaise: number;
  method: string;
  reason: string;
  createdAt: string;
  order: { orderNumber: string; channel: string };
};

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export default function ReportsPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      adminRequest<Report>('/v1/admin/reports/sales'),
      adminRequest<ProductRow[]>('/v1/admin/reports/products'),
      adminRequest<RefundRow[]>('/v1/admin/reports/refunds'),
    ])
      .then(([salesRes, prodRes, refRes]) => {
        setReport(salesRes);
        setProducts(prodRes);
        setRefunds(refRes);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Reports could not load.'));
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
          <Link href="/purchases">Suppliers & purchases</Link>
          <Link href="/orders">Orders</Link>
          <Link href="/pos">Point of sale</Link>
          <Link className="active" href="/reports">
            Sales reports
          </Link>
          <Link href="/crm">CRM & loyalty</Link>
          <Link href="/coupons">Coupons</Link>
          <Link href="/staff">Staff & audit</Link>
          <Link href="/settings">Delivery settings</Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Store reports</h1>
          <span className="tag">Verified paid orders & CSV</span>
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
              {new Date(report.to).toLocaleString('en-IN')} ·{' '}
              <a
                href={`${api}/api/v1/admin/reports/sales?format=csv`}
                target="_blank"
                rel="noreferrer"
              >
                Export sales CSV
              </a>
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
                <small>{report.channels.POS.orders} recorded POS sales</small>
              </article>
            </section>
            <section className="panel">
              <h2>Product performance</h2>
              {products.length === 0 ? (
                <p>No product sales recorded yet.</p>
              ) : (
                products.map((p) => (
                  <p key={p.productId}>
                    <strong>
                      {p.productName} ({p.sku})
                    </strong>{' '}
                    · {p.quantitySold} sold · ₹{(p.revenuePaise / 100).toFixed(2)}
                  </p>
                ))
              )}
            </section>
            <section className="panel">
              <h2>Refunds</h2>
              {refunds.length === 0 ? (
                <p>No refunds recorded.</p>
              ) : (
                refunds.map((r) => (
                  <p key={r.id}>
                    <strong>{r.order.orderNumber}</strong> ({r.order.channel}) · ₹
                    {(r.amountPaise / 100).toFixed(2)} · {r.reason}
                  </p>
                ))
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
