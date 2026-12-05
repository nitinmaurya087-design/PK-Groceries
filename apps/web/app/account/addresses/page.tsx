'use client';
import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
type Address = {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  line1: string;
  line2: string | null;
  locality: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
};
const blank = {
  label: 'Home',
  recipient: '',
  phone: '',
  line1: '',
  line2: '',
  locality: '',
  city: '',
  state: 'Uttar Pradesh',
  postalCode: '',
  isDefault: false,
};
export default function AddressesPage() {
  const [items, setItems] = useState<Address[]>([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  async function load() {
    setItems(await apiRequest<Address[]>('/v1/addresses', {}, true));
  }
  useEffect(() => {
    void import('@/lib/api').then(({ customerSession }) =>
      customerSession().then((signedIn) => {
        if (!signedIn) return;
        setAuthenticated(true);
        load().catch((e) =>
          setError(e instanceof Error ? e.message : 'Saved addresses could not load.'),
        );
      }),
    );
  }, []);
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await apiRequest<Address>(
        `/v1/addresses${editing ? `/${editing}` : ''}`,
        { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(form) },
        true,
      );
      setItems((current) =>
        editing ? current.map((x) => (x.id === editing ? result : x)) : [result, ...current],
      );
      setForm(blank);
      setEditing(null);
      setMessage('Address saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Address could not be saved.');
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/v1/addresses/${id}`, { method: 'DELETE' }, true);
      await load();
      setMessage('Address removed.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Address could not be removed.');
    } finally {
      setBusy(false);
    }
  }
  async function makeDefault(id: string) {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/v1/addresses/${id}/default`, { method: 'POST' }, true);
      await load();
      setMessage('Default address updated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Default address could not be updated.');
    } finally {
      setBusy(false);
    }
  }
  if (!authenticated)
    return (
      <main className="wrap section">
        <p>
          Please <Link href="/login">sign in</Link> to manage saved addresses.
        </p>
      </main>
    );
  return (
    <main className="wrap section">
      <Link href="/account">← Your account</Link>
      <h1>Saved addresses</h1>
      {error && (
        <p role="alert" className="apierror">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <section className="panel">
        <h2>{editing ? 'Edit address' : 'Add an address'}</h2>
        <form className="address-form" onSubmit={save}>
          <input
            required
            maxLength={30}
            placeholder="Label, e.g. Home"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
          />
          <input
            required
            minLength={2}
            maxLength={100}
            placeholder="e.g. Karan Kamal"
            value={form.recipient}
            onChange={(e) => setForm({ ...form, recipient: e.target.value })}
          />
          <input
            required
            type="tel"
            placeholder="Mobile number with country code"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <input
            required
            minLength={4}
            maxLength={150}
            placeholder="House / street"
            value={form.line1}
            onChange={(e) => setForm({ ...form, line1: e.target.value })}
          />
          <input
            maxLength={150}
            placeholder="Apartment / landmark (optional)"
            value={form.line2}
            onChange={(e) => setForm({ ...form, line2: e.target.value })}
          />
          <input
            required
            placeholder="Locality"
            value={form.locality}
            onChange={(e) => setForm({ ...form, locality: e.target.value })}
          />
          <input
            required
            placeholder="City"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
          />
          <input
            required
            pattern="[0-9]{6}"
            minLength={6}
            maxLength={6}
            placeholder="6-digit pincode"
            value={form.postalCode}
            onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
          />
          <label>
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
            />{' '}
            Make default
          </label>
          <button disabled={busy}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Save address'}
          </button>
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm(blank);
              }}
            >
              Cancel
            </button>
          )}
        </form>
      </section>
      <section className="panel">
        <h2>Your addresses ({items.length})</h2>
        {items.map((a) => (
          <article key={a.id} style={{ padding: '14px 0', borderBottom: '1px solid #e8ece6' }}>
            <strong>
              {a.label} {a.isDefault ? '· Default' : ''}
            </strong>
            <p>
              {a.recipient} · {a.phone}
              <br />
              {a.line1}
              {a.line2 ? `, ${a.line2}` : ''}, {a.locality}, {a.city}, {a.state} {a.postalCode}
            </p>
            <button
              disabled={busy}
              onClick={() => {
                setEditing(a.id);
                setForm({
                  label: a.label,
                  recipient: a.recipient,
                  phone: a.phone,
                  line1: a.line1,
                  line2: a.line2 ?? '',
                  locality: a.locality,
                  city: a.city,
                  state: a.state,
                  postalCode: a.postalCode,
                  isDefault: a.isDefault,
                });
              }}
            >
              Edit
            </button>
            {!a.isDefault && (
              <button disabled={busy} onClick={() => makeDefault(a.id)}>
                Make default
              </button>
            )}
            <button disabled={busy} onClick={() => remove(a.id)}>
              Remove
            </button>
          </article>
        ))}
        {!items.length && <p>No saved addresses yet.</p>}
      </section>
    </main>
  );
}
