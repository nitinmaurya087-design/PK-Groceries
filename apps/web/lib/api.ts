export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export function customerToken() {
  return null;
}
export async function customerSession() {
  try {
    await apiRequest('/v1/auth/me', {}, true);
    return true;
  } catch {
    return false;
  }
}
export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  authenticated = false,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (authenticated) headers.delete('Authorization');
  const response = await fetch(`${API_BASE}/api${path}`, {
    ...init,
    headers,
    cache: 'no-store',
    credentials: 'include',
  });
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
