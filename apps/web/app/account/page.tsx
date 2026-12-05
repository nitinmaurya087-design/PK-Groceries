'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
export default function AccountPage() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(Boolean(sessionStorage.getItem('pk-customer-token'))), []);
  function signOut() {
    sessionStorage.removeItem('pk-customer-token');
    setSignedIn(false);
  }
  return (
    <main className="wrap section">
      <Link href="/">← PK Groceries</Link>
      <h1 style={{ marginTop: 24 }}>Your account</h1>
      {signedIn ? (
        <>
          <p>Signed in on this device.</p>
          <p>
            <Link href="/orders">Order history and tracking →</Link>
          </p>
          <p>
            <Link href="/account/addresses">Saved addresses →</Link>
          </p>
          <button onClick={signOut}>Sign out</button>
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
