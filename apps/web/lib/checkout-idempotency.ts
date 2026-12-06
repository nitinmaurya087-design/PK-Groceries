const PENDING_CHECKOUT_KEY = 'pk-pending-checkout-attempt:v1';
const VALID_KEY = /^[A-Za-z0-9._~-]{16,128}$/;

type StoredAttempt = { fingerprint: string; key: string };

export async function getPendingCheckoutKey(payload: unknown, storage: Storage): Promise<string> {
  const payloadFingerprint = await createFingerprint(payload);
  const current = readAttempt(storage);
  if (current && current.fingerprint === payloadFingerprint && VALID_KEY.test(current.key))
    return current.key;

  const key = crypto.randomUUID();
  storage.setItem(
    PENDING_CHECKOUT_KEY,
    JSON.stringify({ fingerprint: payloadFingerprint, key } satisfies StoredAttempt),
  );
  return key;
}

export function clearPendingCheckoutKey(storage: Storage): void {
  storage.removeItem(PENDING_CHECKOUT_KEY);
}

async function createFingerprint(payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalize(payload)));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function readAttempt(storage: Storage): StoredAttempt | null {
  try {
    const value: unknown = JSON.parse(storage.getItem(PENDING_CHECKOUT_KEY) ?? 'null');
    if (
      value &&
      typeof value === 'object' &&
      'fingerprint' in value &&
      typeof value.fingerprint === 'string' &&
      'key' in value &&
      typeof value.key === 'string'
    ) {
      return { fingerprint: value.fingerprint, key: value.key };
    }
  } catch {
    /* Replace an unreadable or stale browser-storage value with a fresh attempt. */
  }
  return null;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nested]) => [key, canonicalize(nested)]),
    );
  }
  return value;
}
