const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
let refreshInFlight: Promise<boolean> | null = null;
async function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API}/api/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}
export function adminToken() {
  return null;
}
export async function adminSession() {
  try {
    const user = await adminRequest<{ role: string }>('/v1/auth/me');
    if (user.role === 'ADMIN' || user.role === 'STAFF') return true;
  } catch {
    /* no active session */
  }
  window.location.replace('/login');
  return false;
}
export async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  headers.delete('Authorization');
  let response = await fetch(`${API}/api${path}`, {
    ...init,
    headers,
    cache: 'no-store',
    credentials: 'include',
  });
  if (response.status === 401 && path !== '/v1/auth/refresh') {
    if (await refreshSession()) {
      response = await fetch(`${API}/api${path}`, {
        ...init,
        headers,
        cache: 'no-store',
        credentials: 'include',
      });
    }
  }
  const result = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const message =
      result &&
      typeof result === 'object' &&
      'message' in result &&
      typeof result.message === 'string'
        ? result.message
        : `Request failed (${response.status}).`;
    if (response.status === 401) {
      sessionStorage.removeItem('pk-admin-token');
      window.location.assign('/login');
    }
    throw new Error(message);
  }
  return result as T;
}
