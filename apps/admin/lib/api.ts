const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export function adminToken() {
  return typeof window === 'undefined' ? null : window.sessionStorage.getItem('pk-admin-token');
}
export async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = adminToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${API}/api${path}`, { ...init, headers, cache: 'no-store' });
  const result = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const message =
      result &&
      typeof result === 'object' &&
      'message' in result &&
      typeof result.message === 'string'
        ? result.message
        : `Request failed (${response.status}).`;
    if (response.status === 401 || response.status === 403) {
      sessionStorage.removeItem('pk-admin-token');
      window.location.assign('/login');
    }
    throw new Error(message);
  }
  return result as T;
}
