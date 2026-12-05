import * as SecureStore from 'expo-secure-store';
export const API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
const TOKEN_KEY = 'pk-customer-token';
export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}
export async function setToken(token: string) {
  return SecureStore.setItemAsync(TOKEN_KEY, token);
}
export async function clearToken() {
  return SecureStore.deleteItemAsync(TOKEN_KEY);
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
  const response = await fetch(`${API}/api${path}`, { ...init, headers });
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
