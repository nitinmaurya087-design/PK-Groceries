'use client';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { loginSchema, registerSchema } from '@pk-groceries/shared';
import { API_BASE } from '@/lib/api';
export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const isRegister = mode === 'register';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    const form = new FormData(event.currentTarget);
    const values = isRegister
      ? {
          name: String(form.get('name') ?? ''),
          email: String(form.get('email') ?? ''),
          phone: String(form.get('phone') ?? ''),
          password: String(form.get('password') ?? ''),
        }
      : {
          identifier: String(form.get('identifier') ?? ''),
          password: String(form.get('password') ?? ''),
        };
    const parsed = isRegister ? registerSchema.safeParse(values) : loginSchema.safeParse(values);
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? 'Check your details.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        `${API_BASE}/api/v1/auth/${mode === 'register' ? 'register' : 'login'}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-PK-Session': 'cookie' },
          credentials: 'include',
          body: JSON.stringify(parsed.data),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setMessage(
          typeof result.message === 'string' ? result.message : 'We could not complete sign in.',
        );
        return;
      }
      sessionStorage.removeItem('pk-customer-token');
      window.location.assign('/cart');
    } catch {
      setMessage('Sign in is temporarily unavailable. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="wrap section" style={{ maxWidth: 520 }}>
      <Link href="/">← PK Groceries</Link>
      <form
        className="loginbox"
        onSubmit={submit}
        style={{ margin: '28px auto', boxShadow: '0 12px 45px #15271d0d' }}
      >
        <div className="brand">
          <span className="mark">PK</span> PK Groceries
        </div>
        <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        <p className="sub">
          {isRegister
            ? 'Save your details for a quicker checkout.'
            : 'Sign in to view your cart and orders.'}
        </p>
        {isRegister && (
          <>
            <label htmlFor="name">Full name</label>
            <input
              id="name"
              name="name"
              autoComplete="name"
              required
              placeholder="e.g. Karan Kamal"
            />
            <label htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="e.g. john@example.com"
            />
            <label htmlFor="phone">Mobile number</label>
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              placeholder="e.g. 9780419971"
            />
          </>
        )}
        {!isRegister && (
          <>
            <label htmlFor="identifier">Email or mobile number</label>
            <input
              id="identifier"
              name="identifier"
              autoComplete="username"
              required
              placeholder="e.g. john@example.com"
            />
          </>
        )}
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          required
          minLength={isRegister ? 10 : 1}
          placeholder={isRegister ? 'At least 10 characters' : 'Your password'}
        />
        <button disabled={busy}>
          {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
        </button>
        {message && (
          <p role="alert" className="error">
            {message}
          </p>
        )}
        <p className="hint">
          {isRegister ? 'Already have an account? ' : 'New to PK Groceries? '}
          <Link href={isRegister ? '/login' : '/register'}>
            {isRegister ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </form>
    </main>
  );
}
