'use client';
import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminRequest, adminToken } from '@/lib/api';
type Settings = {
  serviceablePincodes: string[];
  deliveryChargePaise: number;
  minimumOrderPaise: number;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
};
const defaults: Settings = {
  serviceablePincodes: [],
  deliveryChargePaise: 0,
  minimumOrderPaise: 0,
  pickupEnabled: true,
  deliveryEnabled: false,
};
export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>(defaults);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!adminToken()) {
      window.location.replace('/login');
      return;
    }
    adminRequest<Settings>('/v1/store/settings')
      .then(setSettings)
      .catch((e) => setError(e instanceof Error ? e.message : 'Settings could not load.'));
  }, []);
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const next = await adminRequest<Settings>('/v1/store/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ...settings,
          serviceablePincodes: settings.serviceablePincodes.map((x) => x.trim()).filter(Boolean),
          deliveryChargePaise: Math.round(settings.deliveryChargePaise),
          minimumOrderPaise: Math.round(settings.minimumOrderPaise),
        }),
      });
      setSettings(next);
      setMessage('Delivery and pickup settings saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Settings could not be saved.');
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
          <Link href="/orders">Orders</Link>
          <Link href="/pos">Point of sale</Link>
          <Link href="/reports">Sales reports</Link>
          <Link className="active" href="/settings">
            Delivery settings
          </Link>
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>Delivery and pickup</h1>
          <span className="tag">Admin only</span>
        </header>
        <section className="panel">
          <p className="hint">
            Only enter charges and service areas supplied by the store. Delivery starts disabled.
            Enabling it makes matching pincodes eligible at checkout. Online UPI remains unavailable
            until a real QR URL is configured on the server.
          </p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {message && <p role="status">{message}</p>}
          <form className="product-form" onSubmit={save}>
            <label className="wide">
              Serviceable pincodes, one per line
              <textarea
                rows={5}
                value={settings.serviceablePincodes.join('\n')}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    serviceablePincodes: e.target.value.split(/\s|,|;/).filter(Boolean),
                  })
                }
                placeholder="Enter only confirmed 6-digit pincodes"
              />
            </label>
            <label>
              Delivery charge (INR)
              <input
                type="number"
                min="0"
                step="0.01"
                value={(settings.deliveryChargePaise / 100).toFixed(2)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    deliveryChargePaise: Math.round(Number(e.target.value || 0) * 100),
                  })
                }
              />
            </label>
            <label>
              Minimum delivery order (INR)
              <input
                type="number"
                min="0"
                step="0.01"
                value={(settings.minimumOrderPaise / 100).toFixed(2)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    minimumOrderPaise: Math.round(Number(e.target.value || 0) * 100),
                  })
                }
              />
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={settings.pickupEnabled}
                onChange={(e) => setSettings({ ...settings, pickupEnabled: e.target.checked })}
              />{' '}
              Enable pickup at store
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={settings.deliveryEnabled}
                onChange={(e) => setSettings({ ...settings, deliveryEnabled: e.target.checked })}
              />{' '}
              Enable delivery checkout
            </label>
            <div className="wide">
              <button disabled={busy}>{busy ? 'Saving…' : 'Save store settings'}</button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
