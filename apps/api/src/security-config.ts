import { isIP } from 'node:net';

const DEVELOPMENT_ORIGINS = ['http://localhost:3000', 'http://localhost:3001'];
const DEVELOPMENT_HOSTS = ['localhost', '127.0.0.1'];
const COOKIE_PATH = '/api';
const REFRESH_COOKIE_PATH = '/api/v1/auth';

export type SecurityEnvironment = Record<string, string | undefined>;
export type CookieSameSite = 'lax' | 'strict' | 'none';

export type SecurityConfig = {
  production: boolean;
  jwtSecret: string;
  corsOrigins: string[];
  trustedHosts: string[];
  trustedProxyCidrs: string[];
  requireHttps: boolean;
  cookieDomain?: string;
  cookieSameSite: CookieSameSite;
};

export function parseSecurityConfig(env: SecurityEnvironment): SecurityConfig {
  const production = env.NODE_ENV === 'production';
  const jwtSecret = env.JWT_SECRET ?? '';
  if (production && jwtSecret.length < 32) {
    throw new Error('Production JWT_SECRET must be set and contain at least 32 characters.');
  }
  if (
    production &&
    (!env.DATABASE_URL ||
      !['postgres:', 'postgresql:'].includes(parseDatabaseProtocol(env.DATABASE_URL)))
  ) {
    throw new Error('Production DATABASE_URL must be a PostgreSQL connection URL.');
  }

  const corsOrigins = parseOrigins(env.CORS_ORIGINS, production);
  const trustedHosts = parseHosts(env.TRUSTED_HOSTS, production);
  const trustedProxyCidrs = parseProxyCidrs(env.TRUSTED_PROXY_CIDRS, production);
  const cookieSameSite = parseSameSite(env.SESSION_COOKIE_SAME_SITE);
  const cookieDomain = parseCookieDomain(env.SESSION_COOKIE_DOMAIN, production, trustedHosts);
  if (cookieSameSite === 'none' && !production) {
    throw new Error('SESSION_COOKIE_SAME_SITE=none requires production HTTPS cookies.');
  }
  if (production && env.REQUIRE_HTTPS === 'false') {
    throw new Error('REQUIRE_HTTPS cannot be disabled in production.');
  }

  return {
    production,
    jwtSecret,
    corsOrigins,
    trustedHosts,
    trustedProxyCidrs,
    requireHttps: production || env.REQUIRE_HTTPS === 'true',
    ...(cookieDomain ? { cookieDomain } : {}),
    cookieSameSite,
  };
}

export const securityConfig = parseSecurityConfig(process.env);

export function isAllowedOrigin(origin: string | undefined, config: SecurityConfig): boolean {
  return Boolean(origin && config.corsOrigins.includes(origin));
}

export function isAllowedHost(hostHeader: string | undefined, config: SecurityConfig): boolean {
  if (!hostHeader) return false;
  try {
    const parsed = new URL('http://' + hostHeader);
    if (
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      return false;
    }
    return config.trustedHosts.includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function cookieOptions(config: SecurityConfig, path = COOKIE_PATH) {
  return {
    httpOnly: true,
    secure: config.production,
    sameSite: config.cookieSameSite,
    path,
    ...(config.cookieDomain ? { domain: config.cookieDomain } : {}),
  } as const;
}

export function refreshCookiePath() {
  return REFRESH_COOKIE_PATH;
}

function parseOrigins(value: string | undefined, production: boolean): string[] {
  if (production && !value?.trim()) {
    throw new Error('Production CORS_ORIGINS must list the exact HTTPS web origins.');
  }
  const origins = (value?.split(',') ?? DEVELOPMENT_ORIGINS).map((item) => item.trim());
  if (origins.length === 0 || origins.some((item) => !item)) {
    throw new Error('CORS_ORIGINS must contain one or more exact origins.');
  }
  const normalized = origins.map((origin) => {
    if (origin.includes('*') || origin === 'null') {
      throw new Error('CORS_ORIGINS cannot contain wildcard or opaque origins.');
    }
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error('Invalid CORS origin: ' + origin);
    }
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.origin !== origin ||
      parsed.username ||
      parsed.password
    ) {
      throw new Error('CORS origin must be an exact origin without a path: ' + origin);
    }
    if (production && parsed.protocol !== 'https:') {
      throw new Error('Production CORS origins must use HTTPS.');
    }
    if (production && ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname)) {
      throw new Error('Production CORS origins cannot use a loopback host.');
    }
    return parsed.origin;
  });
  if (new Set(normalized).size !== normalized.length) {
    throw new Error('CORS_ORIGINS cannot contain duplicates.');
  }
  return normalized;
}

function parseHosts(value: string | undefined, production: boolean): string[] {
  if (production && !value?.trim()) {
    throw new Error(
      'Production TRUSTED_HOSTS must list the API hostnames accepted by this service.',
    );
  }
  const hosts = (value?.split(',') ?? DEVELOPMENT_HOSTS).map((host) => host.trim().toLowerCase());
  if (!hosts.length || hosts.some((host) => !host)) {
    throw new Error('TRUSTED_HOSTS must contain one or more hostnames.');
  }
  const normalized = hosts.map((host) => {
    if (host.includes('*') || host.includes('/') || host.includes('@')) {
      throw new Error('Invalid trusted host: ' + host);
    }
    const urlHost = host.includes(':') && !host.startsWith('[') ? '[' + host + ']' : host;
    try {
      const parsed = new URL('http://' + urlHost);
      if (
        parsed.hostname.toLowerCase() !== host.replace(/^\[|\]$/g, '') ||
        parsed.username ||
        parsed.password ||
        parsed.port ||
        parsed.pathname !== '/'
      ) {
        throw new Error('Invalid trusted host: ' + host);
      }
    } catch {
      throw new Error('Invalid trusted host: ' + host);
    }
    return host.replace(/^\[|\]$/g, '');
  });
  if (new Set(normalized).size !== normalized.length) {
    throw new Error('TRUSTED_HOSTS cannot contain duplicates.');
  }
  return normalized;
}

function parseProxyCidrs(value: string | undefined, production: boolean): string[] {
  if (production && !value?.trim()) {
    throw new Error(
      'Production TRUSTED_PROXY_CIDRS must explicitly list the reverse proxy IPs or CIDRs.',
    );
  }
  const cidrs = (value?.split(',') ?? []).map((cidr) => cidr.trim().toLowerCase());
  if (cidrs.some((cidr) => !cidr)) {
    throw new Error('TRUSTED_PROXY_CIDRS cannot contain empty entries.');
  }
  for (const cidr of cidrs) {
    if (['loopback', 'linklocal', 'uniquelocal'].includes(cidr)) continue;
    const [address, prefix, ...extra] = cidr.split('/');
    const version = isIP(address);
    const maxPrefix = version === 4 ? 32 : version === 6 ? 128 : -1;
    if (
      version === 0 ||
      extra.length > 0 ||
      (prefix !== undefined &&
        (!/^\d+$/.test(prefix) || Number(prefix) < 0 || Number(prefix) > maxPrefix))
    ) {
      throw new Error('Invalid trusted proxy address or CIDR: ' + cidr);
    }
  }
  return cidrs;
}

function parseSameSite(value: string | undefined): CookieSameSite {
  const normalized = value?.toLowerCase() ?? 'lax';
  if (!['lax', 'strict', 'none'].includes(normalized)) {
    throw new Error('SESSION_COOKIE_SAME_SITE must be lax, strict, or none.');
  }
  return normalized as CookieSameSite;
}

function parseCookieDomain(
  value: string | undefined,
  production: boolean,
  trustedHosts: string[],
): string | undefined {
  if (!value?.trim()) return undefined;
  const domain = value.trim().toLowerCase().replace(/^\./, '');
  if (
    domain.includes('/') ||
    domain.includes(':') ||
    domain.includes('*') ||
    isIP(domain) !== 0 ||
    !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)
  ) {
    throw new Error('SESSION_COOKIE_DOMAIN must be a valid DNS domain without scheme or path.');
  }
  if (production && !trustedHosts.some((host) => host === domain || host.endsWith('.' + domain))) {
    throw new Error('SESSION_COOKIE_DOMAIN must be a parent domain of a trusted API host.');
  }
  return domain;
}

function parseDatabaseProtocol(value: string): string {
  try {
    return new URL(value).protocol;
  } catch {
    return '';
  }
}
