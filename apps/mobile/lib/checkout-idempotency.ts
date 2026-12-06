import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { clearCheckoutAttempt, getOrCreateCheckoutAttempt } from './checkout-idempotency-core';

export function getPendingCheckoutKey(payload: unknown): Promise<string> {
  return getOrCreateCheckoutAttempt(payload, SecureStore, {
    digest: (value) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value),
    createKey: () => Crypto.randomUUID(),
  });
}

export function clearPendingCheckoutKey(): Promise<void> {
  return clearCheckoutAttempt(SecureStore);
}
