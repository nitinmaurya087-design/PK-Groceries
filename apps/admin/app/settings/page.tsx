'use client';
import { FormEvent, useEffect, useState } from 'react';
import { adminRequest } from '@/lib/api';
import { AdminShell } from '@/components/AdminShell';
type Settings = {
  serviceablePincodes: string[];
  deliveryChargePaise: number;
  minimumOrderPaise: number;
  freeDeliveryAbovePaise: number | null;
  estimatedDeliveryText: string | null;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
};
type ReadinessItem = {
  integration: string;
  configured: boolean;
  mode?: string;
  missingVariables: string[];
  invalidVariables: string[];
};
const defaults: Settings = {
  serviceablePincodes: [],
  deliveryChargePaise: 0,
  minimumOrderPaise: 0,
  freeDeliveryAbovePaise: null,
  estimatedDeliveryText: null,
  pickupEnabled: true,
  deliveryEnabled: false,
};
export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>(defaults);
  const [readiness, setReadiness] = useState<ReadinessItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    Promise.all([
      adminRequest<Settings>('/v1/store/settings'),
      adminRequest<ReadinessItem[]>('/v1/admin/config-readiness').catch(() => []),
    ])
      .then(([s, r]) => {
        setSettings(s);
        setReadiness(r);
      })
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
          freeDeliveryAbovePaise:
            settings.freeDeliveryAbovePaise !== null
              ? Math.round(settings.freeDeliveryAbovePaise)
              : null,
          estimatedDeliveryText: settings.estimatedDeliveryText?.trim() || null,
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
    <AdminShell
      active="/settings"
      title="Delivery and pickup"
      subtitle="Serviceable pincodes, delivery fees, fulfillment toggles, and integration readiness"
      breadcrumbs={[{ label: 'Delivery settings' }]}
      actions={<span className="tag">Admin only</span>}
    >
      <section className="panel" style={{ marginTop: 0, marginBottom: 16 }}>
        <h2>Store profile &amp; business identity</h2>
        <p className="hint">
          Verified store identity details. Missing contact, GST, and policy details remain awaiting
          owner input and are never fabricated.
        </p>
        <div className="data-table-wrap">
          <table className="data-table">
            <tbody>
              <tr>
                <td>
                  <strong>Store &amp; Owner</strong>
                </td>
                <td>PK Groceries · Owner: Ghanshyam Maurya</td>
                <td>
                  <span className="badge badge-success">Verified</span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Location &amp; Hours</strong>
                </td>
                <td>Musafirkhana, Amethi, Uttar Pradesh, India · 6:00 AM–10:00 PM</td>
                <td>
                  <span className="badge badge-success">Verified</span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Currency &amp; Timezone</strong>
                </td>
                <td>INR (₹) · Asia/Kolkata</td>
                <td>
                  <span className="badge badge-success">Verified</span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Support Contact</strong>
                </td>
                <td>+91 8317010462 · nitinmaurya087@gmail.com</td>
                <td>
                  <span className="badge badge-success">Verified</span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>GST Status</strong>
                </td>
                <td>Not GST registered (ordinary non-GST invoices enabled)</td>
                <td>
                  <span className="badge badge-success">Verified</span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Delivery Fees &amp; Return Policy</strong>
                </td>
                <td>Delivery fee, minimum order, free-delivery threshold, and return policy</td>
                <td>
                  <span className="badge badge-warning">Awaiting owner input</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <h2>Delivery and pickup settings</h2>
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
          <label>
            Free delivery threshold (INR, optional)
            <input
              aria-label="Free delivery threshold (INR)"
              type="number"
              min="0"
              step="0.01"
              value={
                settings.freeDeliveryAbovePaise !== null
                  ? (settings.freeDeliveryAbovePaise / 100).toFixed(2)
                  : ''
              }
              onChange={(e) =>
                setSettings({
                  ...settings,
                  freeDeliveryAbovePaise:
                    e.target.value === '' ? null : Math.round(Number(e.target.value) * 100),
                })
              }
              placeholder="Leave blank to disable free delivery"
            />
          </label>
          <label className="wide">
            Estimated delivery window (optional)
            <input
              aria-label="Estimated delivery window"
              maxLength={120}
              value={settings.estimatedDeliveryText ?? ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  estimatedDeliveryText: e.target.value || null,
                })
              }
              placeholder="e.g. Same-day delivery between 6:00 AM and 10:00 PM"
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
      {readiness.length > 0 && (
        <section className="panel">
          <h2>Owner setup &amp; integration readiness checklist</h2>
          <p className="hint">
            Non-secret status check. External providers require owner credentials and real-world
            verification before production launch.
          </p>
          {readiness.map((item) => (
            <article className="admin-product" key={item.integration}>
              <div>
                <strong>
                  {item.integration} {item.mode ? `(${item.mode})` : ''}
                </strong>
                <small>
                  {item.configured
                    ? 'Configured'
                    : [
                        item.missingVariables.length > 0
                          ? `Missing: ${item.missingVariables.join(', ')}`
                          : '',
                        item.invalidVariables.length > 0
                          ? `Invalid: ${item.invalidVariables.join(', ')}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                </small>
              </div>
              <span className="tag">{item.configured ? 'Configured' : 'Action needed'}</span>
            </article>
          ))}
        </section>
      )}
    </AdminShell>
  );
}
