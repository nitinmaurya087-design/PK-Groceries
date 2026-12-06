'use client';

import { useEffect, useState } from 'react';
import { adminRequest } from '@/lib/api';
import { AdminShell } from '@/components/AdminShell';
import { StatCard } from '@/components/AdminUi';
import { RupeeIcon } from '@/components/AdminIcons';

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
type SummaryReport = {
  daily: Channel;
  weekly: Channel;
  monthly: Channel;
  lowStockCount: number;
  nearExpiryCount: number;
};
type ReviewItem = {
  id: string;
  rating: number;
  comment: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  user: { name: string; email: string };
  product: { name: string; slug: string };
};

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export default function ReportsPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [summary, setSummary] = useState<SummaryReport | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [error, setError] = useState('');

  async function loadAll() {
    const [salesRes, prodRes, refRes, sumRes, revRes] = await Promise.all([
      adminRequest<Report>('/v1/admin/reports/sales'),
      adminRequest<ProductRow[]>('/v1/admin/reports/products'),
      adminRequest<RefundRow[]>('/v1/admin/reports/refunds'),
      adminRequest<SummaryReport>('/v1/admin/reports/summary'),
      adminRequest<ReviewItem[]>('/v1/admin/reviews'),
    ]);
    setReport(salesRes);
    setProducts(prodRes);
    setRefunds(refRes);
    setSummary(sumRes);
    setReviews(revRes);
  }

  useEffect(() => {
    void loadAll().catch((e) =>
      setError(e instanceof Error ? e.message : 'Reports could not load.'),
    );
  }, []);

  async function moderateReview(id: string, status: 'APPROVED' | 'REJECTED') {
    await adminRequest(`/v1/admin/reviews/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAll();
  }

  return (
    <AdminShell
      active="/reports"
      title="Store reports"
      subtitle="Verified paid sales, channel breakdown, product performance, and refund ledger"
      breadcrumbs={[{ label: 'Sales reports' }]}
      actions={<span className="tag">Verified paid orders &amp; CSV</span>}
    >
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
          <section className="grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <StatCard
              gold
              label="Online sales"
              value={`₹${(report.channels.ONLINE.salesPaise / 100).toFixed(2)}`}
              sublabel={`${report.channels.ONLINE.orders} verified paid orders`}
              icon={<RupeeIcon size={15} />}
            />
            <StatCard
              label="Physical store POS"
              value={`₹${(report.channels.POS.salesPaise / 100).toFixed(2)}`}
              sublabel={`${report.channels.POS.orders} recorded POS sales`}
              icon={<RupeeIcon size={15} />}
            />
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
          {summary && (
            <section className="panel">
              <h2>Daily / Weekly / Monthly Summary</h2>
              <p className="hint">
                Daily: {summary.daily.orders} orders (₹{(summary.daily.salesPaise / 100).toFixed(2)}
                ) · Weekly: {summary.weekly.orders} orders (₹
                {(summary.weekly.salesPaise / 100).toFixed(2)}) · Monthly: {summary.monthly.orders}{' '}
                orders (₹{(summary.monthly.salesPaise / 100).toFixed(2)})
              </p>
              <p className="hint">
                Low stock alerts: {summary.lowStockCount} · Near-expiry batches:{' '}
                {summary.nearExpiryCount} ·{' '}
                <a href={`${api}/api/v1/admin/reports/summary?format=csv`}>Download Summary CSV</a>
              </p>
            </section>
          )}
          <section className="panel">
            <h2>Customer review moderation</h2>
            {reviews.length === 0 ? (
              <p>No customer reviews submitted yet.</p>
            ) : (
              reviews.map((rev) => (
                <article className="admin-product" key={rev.id}>
                  <div>
                    <strong>
                      {rev.product.name} · {'★'.repeat(rev.rating)} ({rev.status})
                    </strong>
                    <small>
                      {rev.user.name} · {rev.comment ?? 'No written feedback'}
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" onClick={() => void moderateReview(rev.id, 'APPROVED')}>
                      Approve
                    </button>
                    <button type="button" onClick={() => void moderateReview(rev.id, 'REJECTED')}>
                      Reject
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        </>
      )}
    </AdminShell>
  );
}
