'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

type LoyaltyWallet = {
  balancePoints: number;
  totalEarned: number;
  totalRedeemed: number;
  rulesConfigured: boolean;
  redemptionNote: string;
  transactions: Array<{ id: string; points: number; reason: string; createdAt: string }>;
};

export default function LoyaltyWalletPage() {
  const [wallet, setWallet] = useState<LoyaltyWallet | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<LoyaltyWallet>('/v1/loyalty/wallet', {}, true)
      .then(setWallet)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Sign in to view your loyalty wallet.'),
      );
  }, []);

  return (
    <main className="wrap section">
      <Link href="/account">← Account</Link>
      <h1>Loyalty wallet</h1>
      {error ? (
        <p className="apierror">{error}</p>
      ) : !wallet ? (
        <p>Loading loyalty balance…</p>
      ) : (
        <div style={{ display: 'grid', gap: 16, marginTop: 16 }}>
          <section className="panel">
            <h2>Points balance: {wallet.balancePoints}</h2>
            <p className="hint">
              Earned: {wallet.totalEarned} pts · Redeemed: {wallet.totalRedeemed} pts
            </p>
            {!wallet.rulesConfigured && (
              <p className="hint" style={{ marginTop: 8 }}>
                {wallet.redemptionNote}
              </p>
            )}
          </section>
          <section className="panel">
            <h2>Points history</h2>
            {wallet.transactions.length === 0 ? (
              <p className="hint">No loyalty transactions recorded yet.</p>
            ) : (
              <ul>
                {wallet.transactions.map((t) => (
                  <li key={t.id}>
                    {t.points > 0 ? `+${t.points}` : t.points} pts — {t.reason} (
                    {new Date(t.createdAt).toLocaleDateString('en-IN')})
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
