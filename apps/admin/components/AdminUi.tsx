import type { ReactNode } from 'react';

type BadgeTone = 'success' | 'warning' | 'error' | 'info' | 'gold' | 'neutral';

export function resolveStatusTone(value: string): BadgeTone {
  const upper = value.toUpperCase();
  if (
    ['PAID', 'DELIVERED', 'CONFIRMED', 'ACTIVE', 'OPEN', 'SENT', 'RESOLVED', 'CONFIGURED'].includes(
      upper,
    )
  ) {
    return 'success';
  }
  if (
    [
      'PENDING',
      'PACKING',
      'READY_FOR_PICKUP',
      'OUT_FOR_DELIVERY',
      'PARTIALLY_RECEIVED',
      'IN_PROGRESS',
      'LOW STOCK',
    ].includes(upper)
  ) {
    return 'warning';
  }
  if (['CANCELLED', 'FAILED', 'INACTIVE', 'OUT OF STOCK', 'CLOSED', 'DISABLED'].includes(upper)) {
    return 'error';
  }
  if (['DEMO', 'POS', 'RAZORPAY', 'UPI_MANUAL'].includes(upper)) {
    return 'gold';
  }
  if (['ONLINE', 'REFUNDED'].includes(upper)) {
    return 'info';
  }
  return 'neutral';
}

export function StatusBadge({ label, tone }: { label: string; tone?: BadgeTone }) {
  const resolved = tone ?? resolveStatusTone(label);
  return <span className={`badge badge-${resolved}`}>{label.replaceAll('_', ' ')}</span>;
}

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  gold = false,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: ReactNode;
  gold?: boolean;
}) {
  return (
    <article className={`card${gold ? ' card-gold' : ''}`}>
      <div className="card-head">
        <small>{label}</small>
        {icon && <span className="card-icon">{icon}</span>}
      </div>
      <strong>{value}</strong>
      {sublabel && <small>{sublabel}</small>}
    </article>
  );
}

export type BarDatum = {
  label: string;
  value: number;
  displayValue: string;
  hint?: string;
};

export function AnalyticsBarChart({
  title,
  subtitle,
  data,
  emptyText,
}: {
  title: string;
  subtitle?: string;
  data: BarDatum[];
  emptyText: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));

  return (
    <section className="panel">
      <div className="order-head" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: 0 }}>{title}</h2>
          {subtitle && <small style={{ color: 'var(--text-muted)' }}>{subtitle}</small>}
        </div>
      </div>
      {data.length === 0 ? (
        <p className="hint" style={{ margin: 0 }}>
          {emptyText}
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {data.map((item) => {
            const pct = Math.max(4, Math.round((item.value / max) * 100));
            return (
              <div key={item.label} title={item.hint ?? `${item.label}: ${item.displayValue}`}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: 10,
                    fontSize: 13,
                  }}
                >
                  <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                    {item.label}
                  </span>
                  <span
                    style={{
                      color: 'var(--gold-secondary)',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {item.displayValue}
                  </span>
                </div>
                <div className="chart-bar-track">
                  <div className="chart-bar-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div style={{ padding: '20px 4px' }}>
      <strong style={{ display: 'block', color: 'var(--text-primary)', fontSize: 14 }}>
        {title}
      </strong>
      <p className="hint" style={{ marginTop: 4, marginBottom: 0 }}>
        {description}
      </p>
    </div>
  );
}
