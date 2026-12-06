'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { AdminSidebar, MobileMenuToggle } from '@/components/AdminSidebar';

export function AdminShell({
  active,
  title,
  subtitle,
  breadcrumbs,
  actions,
  children,
}: {
  active: string;
  title: string;
  subtitle?: string;
  breadcrumbs?: Array<{ label: string; href?: string }>;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="shell">
      <AdminSidebar
        active={active}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <main className="main">
        <header className="top">
          <div className="top-left">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <MobileMenuToggle onClick={() => setMobileOpen(true)} />
              <div className="breadcrumbs" aria-label="Breadcrumb">
                <Link href="/dashboard">PK Groceries</Link>
                {(breadcrumbs ?? [{ label: title }]).map((crumb, idx) => (
                  <span key={`${crumb.label}-${idx}`} style={{ display: 'inline-flex', gap: 6 }}>
                    <span>/</span>
                    {crumb.href ? (
                      <Link href={crumb.href}>{crumb.label}</Link>
                    ) : (
                      <span style={{ color: 'var(--text-secondary)' }}>{crumb.label}</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
            <h1>{title}</h1>
            {subtitle && <p className="top-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="stock-form">{actions}</div>}
        </header>
        {children}
      </main>
    </div>
  );
}
