'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { API_BASE, apiRequest, customerSession } from '@/lib/api';
import type { FormEvent } from 'react';
type Profile = { id: string; name: string; email: string; phone: string; role: string };
type DeviceSession = {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
};
export default function AccountPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    void customerSession().then(async (active) => {
      setSignedIn(active);
      if (!active) return;
      try {
        const [me, activeSessions] = await Promise.all([
          apiRequest<Profile>('/v1/auth/me', {}, true),
          apiRequest<DeviceSession[]>('/v1/auth/sessions', {}, true),
        ]);
        setProfile(me);
        setSessions(activeSessions);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Account could not load.');
      }
    });
  }, []);
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const data = new FormData(event.currentTarget);
    try {
      const updated = await apiRequest<Profile>(
        '/v1/auth/profile',
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: data.get('name'),
            email: data.get('email'),
            phone: data.get('phone'),
            ...(data.get('currentPassword')
              ? { currentPassword: data.get('currentPassword') }
              : {}),
          }),
        },
        true,
      );
      setProfile(updated);
      setMessage('Account details saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Account details could not be saved.');
    }
  }
  async function revokeDevice(id: string) {
    try {
      await apiRequest(`/v1/auth/sessions/${id}`, { method: 'DELETE' }, true);
      setSessions((current) => current.filter((session) => session.id !== id));
      if (sessions.find((session) => session.id === id)?.current) setSignedIn(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Device session could not be revoked.');
    }
  }
  async function revokeAll() {
    try {
      await apiRequest('/v1/auth/logout-all', { method: 'POST' }, true);
      setSessions([]);
      setSignedIn(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sessions could not be revoked.');
    }
  }
  async function signOut() {
    await fetch(`${API_BASE}/api/v1/auth/logout`, { method: 'POST', credentials: 'include' });
    sessionStorage.removeItem('pk-customer-token');
    setSignedIn(false);
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await apiRequest(
        '/v1/auth/password',
        {
          method: 'PATCH',
          body: JSON.stringify({
            currentPassword: form.get('currentPassword'),
            newPassword: form.get('newPassword'),
          }),
        },
        true,
      );
      formElement.reset();
      setMessage('Password changed. Other signed-in devices have been signed out.');
      setSessions((current) => current.filter((session) => session.current));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Password could not be changed.');
    }
  }
  return (
    <main className="wrap section">
      <Link href="/">← PK Groceries</Link>
      <h1 style={{ marginTop: 24 }}>Your account</h1>
      {signedIn ? (
        <>
          <h2>Account details</h2>
          {profile && (
            <form onSubmit={saveProfile} className="address-form">
              <label>
                Name
                <input
                  name="name"
                  defaultValue={profile.name}
                  required
                  minLength={2}
                  maxLength={100}
                />
              </label>
              <label>
                Email
                <input name="email" type="email" defaultValue={profile.email} required />
              </label>
              <label>
                Phone
                <input name="phone" type="tel" defaultValue={profile.phone} required />
              </label>
              <label>
                Current password (required only when changing email or phone)
                <input name="currentPassword" type="password" autoComplete="current-password" />
              </label>
              <button>Save account details</button>
            </form>
          )}
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
          <h2>Change password</h2>
          <form onSubmit={changePassword} className="address-form">
            <label>
              Current password
              <input
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <label>
              New password
              <input
                name="newPassword"
                type="password"
                autoComplete="new-password"
                minLength={10}
                maxLength={128}
                required
              />
            </label>
            <button>Change password</button>
          </form>
          <p>
            <Link href="/orders">Order history and tracking →</Link>
          </p>
          <p>
            <Link href="/wishlist">Saved wishlist →</Link>
          </p>
          <p>
            <Link href="/account/addresses">Saved addresses →</Link>
          </p>
          <p>
            <Link href="/account/support">Loyalty, notifications &amp; support →</Link>
          </p>
          <button onClick={signOut}>Sign out</button>
          <h2>Signed-in devices</h2>
          {sessions.map((session) => (
            <p key={session.id}>
              {session.current ? 'This device' : session.userAgent || 'Other device'} · last active{' '}
              {new Date(session.lastUsedAt).toLocaleString()} (last refreshed){' '}
              <button onClick={() => void revokeDevice(session.id)}>Sign out</button>
            </p>
          ))}
          <button onClick={() => void revokeAll()}>Sign out all devices</button>
        </>
      ) : (
        <p>
          <Link href="/login">Sign in</Link> or <Link href="/register">create an account</Link> to
          manage your orders.
        </p>
      )}
    </main>
  );
}
