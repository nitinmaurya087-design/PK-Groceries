import Link from 'next/link';

type StorePolicies = {
  privacyPolicyText: string | null;
  termsText: string | null;
  shippingPolicyText: string | null;
  returnPolicyText: string | null;
  refundPolicyText: string | null;
};

const api = process.env.API_URL ?? 'http://localhost:4000';

export default async function PoliciesPage() {
  let policies: StorePolicies = {
    privacyPolicyText: null,
    termsText: null,
    shippingPolicyText: null,
    returnPolicyText: null,
    refundPolicyText: null,
  };
  try {
    const res = await fetch(`${api}/api/v1/store/policies`, { cache: 'no-store' });
    if (res.ok) policies = (await res.json()) as StorePolicies;
  } catch {
    /* keep defaults */
  }

  const sections = [
    { title: 'Privacy Policy', body: policies.privacyPolicyText },
    { title: 'Terms and Conditions', body: policies.termsText },
    { title: 'Shipping & Delivery Policy', body: policies.shippingPolicyText },
    { title: 'Returns & Cancellations Policy', body: policies.returnPolicyText },
    { title: 'Refund Policy', body: policies.refundPolicyText },
  ];

  return (
    <main className="wrap section">
      <Link href="/">← PK Groceries</Link>
      <h1>Store policies &amp; customer privacy</h1>
      <p className="hint">
        PK Groceries · Musafirkhana, Amethi, Uttar Pradesh, India · Support: +91 8317010462 ·{' '}
        <a href="mailto:nitinmaurya087@gmail.com">nitinmaurya087@gmail.com</a>
      </p>
      <div style={{ display: 'grid', gap: 16, marginTop: 20 }}>
        {sections.map((s) => (
          <section className="panel" key={s.title}>
            <h2>{s.title}</h2>
            <p className={s.body ? '' : 'hint'}>
              {s.body ?? 'Policy text is pending final owner confirmation and publication.'}
            </p>
          </section>
        ))}
      </div>
    </main>
  );
}
