import * as SecureStore from 'expo-secure-store';
export const API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
const TOKEN_KEY = 'pk-customer-token';
const REFRESH_KEY = 'pk-customer-refresh-token';
let refreshInFlight: Promise<boolean> | null = null;
export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}
export async function setToken(token: string, refreshToken?: string) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  if (refreshToken) await SecureStore.setItemAsync(REFRESH_KEY, refreshToken);
}
export async function clearToken() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}
async function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
      if (!refreshToken) return false;
      try {
        const response = await fetch(`${API}/api/v1/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!response.ok) return false;
        const result = (await response.json()) as { accessToken: string; refreshToken: string };
        await setToken(result.accessToken, result.refreshToken);
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}
export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  authenticated = false,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (authenticated) {
    const token = await getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }
  let response = await fetch(`${API}/api${path}`, { ...init, headers });
  if (response.status === 401 && authenticated && path !== '/v1/auth/refresh') {
    if (await refreshSession()) {
      const updated = new Headers(init.headers);
      if (init.body && !updated.has('Content-Type'))
        updated.set('Content-Type', 'application/json');
      const token = await getToken();
      if (token) updated.set('Authorization', `Bearer ${token}`);
      response = await fetch(`${API}/api${path}`, { ...init, headers: updated });
    }
  }
  const body = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
        ? body.message
        : `Request failed (${response.status}).`;
    if (response.status === 401 && authenticated) await clearToken();
    throw new Error(message);
  }
  return body as T;
}
