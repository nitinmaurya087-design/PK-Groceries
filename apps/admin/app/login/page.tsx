'use client';
import { FormEvent, useState } from 'react';
import { loginSchema } from '@pk-groceries/shared';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export default function Login() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    const form = new FormData(event.currentTarget);
    const values = {
      identifier: String(form.get('identifier') ?? ''),
      password: String(form.get('password') ?? ''),
    };
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? 'Check your details.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${api}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-PK-Session': 'cookie' },
        credentials: 'include',
        body: JSON.stringify(parsed.data),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(typeof result.message === 'string' ? result.message : 'Could not sign in.');
        return;
      }
      if (result.user.role !== 'ADMIN' && result.user.role !== 'STAFF') {
        setMessage('This account does not have store access.');
        return;
      }
      sessionStorage.removeItem('pk-admin-token');
      window.location.assign('/dashboard');
    } catch {
      setMessage('The sign-in service is unavailable. Start the API and database, then try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="loginbox" onSubmit={submit}>
        <div className="brand" style={{ borderBottom: 0, padding: 0, marginBottom: 20 }}>
          <span className="mark">PK</span>
          <div className="brand-text">
            <span className="brand-name">PK Groceries</span>
            <span className="brand-sub">Operations Console</span>
          </div>
        </div>
        <h1>Store sign in</h1>
        <p className="hint">
          Use an authorized staff account to access store operations. Customer accounts cannot enter
          the dashboard.
        </p>
        <label htmlFor="identifier">Email or phone</label>
        <input
          id="identifier"
          name="identifier"
          autoComplete="username"
          required
          placeholder="e.g. name@example.com"
        />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <button disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
        {message && (
          <p role="alert" className="error">
            {message}
          </p>
        )}
      </form>
    </main>
  );
}
