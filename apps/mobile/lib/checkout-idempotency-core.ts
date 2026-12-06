const ATTEMPT_KEY = 'pk-pending-checkout-attempt-v1';
const VALID_KEY = /^[A-Za-z0-9._~-]{16,128}$/;

export type CheckoutAttemptStorage = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};
export type CheckoutAttemptCrypto = {
  digest(value: string): Promise<string>;
  createKey(): string;
};
type StoredAttempt = { fingerprint: string; key: string };

export async function getOrCreateCheckoutAttempt(
  payload: unknown,
  storage: CheckoutAttemptStorage,
  crypto: CheckoutAttemptCrypto,
): Promise<string> {
  const fingerprint = await crypto.digest(JSON.stringify(canonicalize(payload)));
  const current = await readAttempt(storage);
  if (current && current.fingerprint === fingerprint && VALID_KEY.test(current.key)) {
    return current.key;
  }
  const key = crypto.createKey();
  await storage.setItemAsync(
    ATTEMPT_KEY,
    JSON.stringify({ fingerprint, key } satisfies StoredAttempt),
  );
  return key;
}

export async function clearCheckoutAttempt(storage: CheckoutAttemptStorage): Promise<void> {
  await storage.deleteItemAsync(ATTEMPT_KEY);
}

async function readAttempt(storage: CheckoutAttemptStorage): Promise<StoredAttempt | null> {
  try {
    const value: unknown = JSON.parse((await storage.getItemAsync(ATTEMPT_KEY)) ?? 'null');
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
    /* Replace an unreadable or stale secure-storage value with a fresh attempt. */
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
