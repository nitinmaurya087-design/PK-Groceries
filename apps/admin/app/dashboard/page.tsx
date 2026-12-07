'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest, adminSession } from '@/lib/api';
import { AdminShell } from '@/components/AdminShell';
import { AnalyticsBarChart, EmptyState, StatCard, StatusBadge } from '@/components/AdminUi';
import {
  AlertIcon,
  CrmIcon,
  OrdersIcon,
  ProductsIcon,
  RefreshIcon,
  RupeeIcon,
} from '@/components/AdminIcons';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

type DashboardMetrics = {
  ordersToday: number;
  todaysOrders?: number;
  totalOrders?: number;
  pendingOrders?: number;
  completedOrders?: number;
  cancelledOrders?: number;
  refundedOrders?: number;
  refundedTotalPaise?: number;
  activeProducts: number;
  totalProducts?: number;
  customers: number;
  lowStockProducts: number;
  outOfStockProducts?: number;
  verifiedPaidSalesTodayPaise: number;
  averageOrderValuePaise?: number;
  recentOrders?: Array<{
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus?: string;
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
};

export default function Dashboard() {
  const [state, setState] = useState('Checking API…');
  const [error, setError] = useState('');
  const [days, setDays] = useState('1');
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);

  const loadDashboard = useCallback(async (selectedDays: string) => {
    setError('');
    setLoading(true);
    try {
      const data = await adminRequest<DashboardMetrics>(`/v1/admin/dashboard?days=${selectedDays}`);
      setMetrics(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dashboard metrics could not load.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    adminSession().then((signedIn) => {
      if (!active || !signedIn) return;
      fetch(`${api}/api/health/ready`, { cache: 'no-store' })
        .then((r) => {
          if (!active) return;
          if (!r.ok) {
            setState('API is running but the database is not ready');
            return;
          }
          setState('API and database connected');
          void loadDashboard(days);
        })
        .catch(() => {
          if (active) setState('API unavailable. Start the API and database to load store data.');
        });
    });
    return () => {
      active = false;
    };
  }, [days, loadDashboard]);

  const bestSellingBars = (metrics?.bestSellingProducts ?? []).map((p) => ({
    label: p.productName,
    value: p.revenuePaise,
    displayValue: `₹${(p.revenuePaise / 100).toFixed(2)} (${p.quantitySold} sold)`,
  }));

  const statusDistribution = metrics
    ? [
        {
          label: 'Pending / Active Fulfillment',
          value: metrics.pendingOrders ?? 0,
          displayValue: `${metrics.pendingOrders ?? 0} orders`,
        },
        {
          label: 'Completed / Delivered',
          value: metrics.completedOrders ?? 0,
          displayValue: `${metrics.completedOrders ?? 0} orders`,
        },
        {
          label: 'Cancelled',
          value: metrics.cancelledOrders ?? 0,
          displayValue: `${metrics.cancelledOrders ?? 0} orders`,
        },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <AdminShell
      active="/dashboard"
      title="Store overview"
      subtitle={`Live store operations · ${new Date().toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}`}
      breadcrumbs={[{ label: 'Overview' }]}
      actions={
        <>
          <select aria-label="Date range" value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">Today</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
          <button
            type="button"
            className="secondary"
            disabled={loading}
            onClick={() => void loadDashboard(days)}
          >
            <RefreshIcon size={14} />
            Refresh
          </button>
          <span className="tag">Live database</span>
        </>
      }
    >
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <section className="grid">
        <StatCard
          gold
          label="Verified paid sales"
          value={metrics ? `₹${(metrics.verifiedPaidSalesTodayPaise / 100).toFixed(2)}` : '—'}
          sublabel={`Avg order: ${
            metrics?.averageOrderValuePaise !== undefined
              ? `₹${(metrics.averageOrderValuePaise / 100).toFixed(2)}`
              : '—'
          }`}
          icon={<RupeeIcon size={15} />}
        />
        <StatCard
          label="Period orders"
          value={metrics?.ordersToday ?? '—'}
          sublabel={`Today: ${metrics?.todaysOrders ?? '—'} · All-time: ${metrics?.totalOrders ?? '—'}`}
          icon={<OrdersIcon size={15} />}
        />
        <StatCard
          label="Order fulfillment"
          value={metrics ? `${metrics.pendingOrders ?? 0} pending` : '—'}
          sublabel={`Completed: ${metrics?.completedOrders ?? '—'} · Cancelled: ${metrics?.cancelledOrders ?? '—'}`}
          icon={<OrdersIcon size={15} />}
        />
        <StatCard
          label="Refunds (period)"
          value={metrics ? `₹${((metrics.refundedTotalPaise ?? 0) / 100).toFixed(2)}` : '—'}
          sublabel={`${metrics?.refundedOrders ?? '—'} refund(s) recorded`}
          icon={<RupeeIcon size={15} />}
        />
        <StatCard
          label="Inventory alerts"
          value={metrics ? `${metrics.lowStockProducts} low` : '—'}
          sublabel={`Out of stock: ${metrics?.outOfStockProducts ?? '—'}`}
          icon={<AlertIcon size={15} />}
        />
        <StatCard
          label="Catalog & customers"
          value={metrics ? `${metrics.activeProducts} active` : '—'}
          sublabel={`Total products: ${metrics?.totalProducts ?? '—'} · Customers: ${metrics?.customers ?? '—'}`}
          icon={<CrmIcon size={15} />}
        />
      </section>

      <div className="panel-split">
        <AnalyticsBarChart
          title="Best-selling products"
          subtitle="Revenue & quantity sold in selected period"
          data={bestSellingBars}
          emptyText="No completed product sales recorded in this reporting window."
        />
        <AnalyticsBarChart
          title="Order status distribution"
          subtitle="Fulfillment breakdown for selected period"
          data={statusDistribution}
          emptyText="No orders placed in this reporting window."
        />
      </div>

      <section className="panel">
        <div className="order-head">
          <div>
            <h2 style={{ margin: 0 }}>Channel breakdown &amp; quick actions</h2>
            <small>{state}</small>
          </div>
          <div className="stock-form">
            <Link href="/products">
              <button type="button" className="secondary">
                <ProductsIcon size={14} /> Manage products
              </button>
            </Link>
            <Link href="/orders">
              <button type="button" className="secondary">
                <OrdersIcon size={14} /> Process orders
              </button>
            </Link>
            <Link href="/pos">
              <button type="button">Open POS</button>
            </Link>
          </div>
        </div>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
          Online:{' '}
          <strong style={{ color: 'var(--text-primary)' }}>
            {metrics?.onlineVsPos?.ONLINE
              ? `${metrics.onlineVsPos.ONLINE.orders} (₹${(metrics.onlineVsPos.ONLINE.salesPaise / 100).toFixed(2)})`
              : '0 (₹0.00)'}
          </strong>{' '}
          · POS:{' '}
          <strong style={{ color: 'var(--text-primary)' }}>
            {metrics?.onlineVsPos?.POS
              ? `${metrics.onlineVsPos.POS.orders} (₹${(metrics.onlineVsPos.POS.salesPaise / 100).toFixed(2)})`
              : '0 (₹0.00)'}
          </strong>
        </p>
      </section>

      <section className="panel">
        <h2>Recent orders</h2>
        {!metrics?.recentOrders || metrics.recentOrders.length === 0 ? (
          <EmptyState
            title="No recent orders"
            description="New online and POS orders will appear here in real time."
          />
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Channel</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {metrics.recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.orderNumber}</strong>
                    </td>
                    <td>
                      <StatusBadge label={o.channel} />
                    </td>
                    <td>
                      <StatusBadge label={o.status} />
                    </td>
                    <td>
                      <StatusBadge label={o.paymentStatus ?? 'PENDING'} />
                    </td>
                    <td style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                      ₹{(o.totalPaise / 100).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminShell>
  );
}
