'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { adminRequest } from '@/lib/api';
import {
  CouponsIcon,
  CrmIcon,
  InventoryIcon,
  MenuIcon,
  OrdersIcon,
  OverviewIcon,
  PosIcon,
  ProductsIcon,
  PurchasesIcon,
  ReportsIcon,
  SettingsIcon,
  SignOutIcon,
  StaffIcon,
} from '@/components/AdminIcons';

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
};

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Core Operations',
    items: [
      { href: '/dashboard', label: 'Overview', icon: <OverviewIcon size={16} /> },
      { href: '/orders', label: 'Orders', icon: <OrdersIcon size={16} /> },
      { href: '/pos', label: 'Point of sale', icon: <PosIcon size={16} /> },
    ],
  },
  {
    title: 'Catalogue & Stock',
    items: [
      { href: '/products', label: 'Products & categories', icon: <ProductsIcon size={16} /> },
      { href: '/inventory', label: 'Inventory', icon: <InventoryIcon size={16} /> },
      { href: '/purchases', label: 'Suppliers & purchases', icon: <PurchasesIcon size={16} /> },
    ],
  },
  {
    title: 'Growth & Insights',
    items: [
      { href: '/reports', label: 'Sales reports', icon: <ReportsIcon size={16} /> },
      { href: '/crm', label: 'CRM & loyalty', icon: <CrmIcon size={16} /> },
      { href: '/coupons', label: 'Coupons', icon: <CouponsIcon size={16} /> },
    ],
  },
  {
    title: 'Administration',
    items: [
      { href: '/staff', label: 'Staff & audit', icon: <StaffIcon size={16} /> },
      { href: '/settings', label: 'Delivery settings', icon: <SettingsIcon size={16} /> },
    ],
  },
];

export function AdminSidebar({
  active,
  mobileOpen = false,
  onCloseMobile,
}: {
  active: string;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}) {
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      await adminRequest('/v1/auth/logout', { method: 'POST' });
    } catch {
      /* clear local state even if session already expired */
    } finally {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('pk-admin-token');
      }
      window.location.replace('/login');
    }
  }

  return (
    <>
      <div
        className={`sidebar-backdrop${mobileOpen ? ' open' : ''}`}
        onClick={() => onCloseMobile?.()}
        aria-hidden="true"
      />
      <aside className={`side${mobileOpen ? ' open' : ''}`}>
        <div className="brand">
          <span className="mark">PK</span>
          <div className="brand-text">
            <span className="brand-name">PK Groceries</span>
            <span className="brand-sub">Operations Console</span>
          </div>
        </div>
        <nav aria-label="Admin navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="nav-group">
              <div className="nav-group-label">{group.title}</div>
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  className={active === item.href ? 'active' : ''}
                  href={item.href}
                  onClick={() => onCloseMobile?.()}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-footer">
          <div className="side-user">
            <span className="side-user-avatar">PK</span>
            <div className="side-user-meta">
              <strong>Store Console</strong>
              <small>Authenticated session</small>
            </div>
          </div>
          <button
            type="button"
            className="secondary"
            disabled={signingOut}
            onClick={() => void signOut()}
          >
            <SignOutIcon size={15} />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </aside>
    </>
  );
}

export function MobileMenuToggle({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="mobile-menu-btn"
      aria-label="Open navigation menu"
      onClick={onClick}
    >
      <MenuIcon size={18} />
    </button>
  );
}
