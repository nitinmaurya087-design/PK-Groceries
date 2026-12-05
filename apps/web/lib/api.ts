export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export function customerToken() {
  return typeof window === 'undefined' ? null : window.sessionStorage.getItem('pk-customer-token');
}
export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  authenticated = false,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (authenticated) {
    const token = customerToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(`${API_BASE}/api${path}`, { ...init, headers, cache: 'no-store' });
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | T | null;
  if (!response.ok) {
    const message =
      payload &&
      typeof payload === 'object' &&
      'message' in payload &&
      typeof payload.message === 'string'
        ? payload.message
        : `Request failed (${response.status}).`;
    if (response.status === 401 && typeof window !== 'undefined') {
      window.sessionStorage.removeItem('pk-customer-token');
      if (window.location.pathname !== '/login') window.location.assign('/login');
    }
    throw new Error(message);
  }
  return payload as T;
}
