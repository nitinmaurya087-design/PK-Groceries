import * as SecureStore from 'expo-secure-store';

function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(url.trim());
}

export function resolveMobileApiConfig(
  rawUrl: string | undefined,
  isDevBuild: boolean,
): { apiUrl: string; error: string | null } {
  const configured = rawUrl?.trim().replace(/\/+$/, '') ?? '';
  if (!isDevBuild) {
    if (!configured || isLocalhostUrl(configured)) {
      return {
        apiUrl: '',
        error:
          'Store API URL is not configured for this build. Set EXPO_PUBLIC_API_URL to a valid HTTPS API URL before building.',
      };
    }
    try {
      const parsed = new URL(configured);
      if (parsed.protocol !== 'https:') {
        return {
          apiUrl: '',
          error:
            'EXPO_PUBLIC_API_URL must use HTTPS for non-development preview/production builds.',
        };
      }
    } catch {
      return {
        apiUrl: '',
        error: 'EXPO_PUBLIC_API_URL is not a valid URL.',
      };
    }
  }
  return { apiUrl: configured || 'http://localhost:4000', error: null };
}

const isDevBuild = typeof __DEV__ === 'undefined' ? true : __DEV__;
const resolvedApiConfig = resolveMobileApiConfig(process.env.EXPO_PUBLIC_API_URL, isDevBuild);

export const API_CONFIG_ERROR: string | null = resolvedApiConfig.error;
export const API = resolvedApiConfig.apiUrl;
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
const REQUEST_TIMEOUT_MS = 15_000;

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw new Error('Unable to reach the store server. Check your internet connection.');
  } finally {
    clearTimeout(timer);
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  authenticated = false,
): Promise<T> {
  if (API_CONFIG_ERROR) {
    throw new Error(API_CONFIG_ERROR);
  }
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (authenticated) {
    const token = await getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }
  let response = await fetchWithTimeout(`${API}/api${path}`, { ...init, headers });
  if (response.status === 401 && authenticated && path !== '/v1/auth/refresh') {
    if (await refreshSession()) {
      const updated = new Headers(init.headers);
      if (init.body && !updated.has('Content-Type'))
        updated.set('Content-Type', 'application/json');
      const token = await getToken();
      if (token) updated.set('Authorization', `Bearer ${token}`);
      response = await fetchWithTimeout(`${API}/api${path}`, { ...init, headers: updated });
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
