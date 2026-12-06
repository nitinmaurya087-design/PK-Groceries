import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  cookieOptions,
  isAllowedHost,
  isAllowedOrigin,
  parseSecurityConfig,
} from './security-config';

const validProduction = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://user:password@db.example.com:5432/pk_groceries',
  JWT_SECRET: 'test-production-secret-that-is-at-least-32-chars',
  CORS_ORIGINS: 'https://shop.example.com,https://admin.example.com',
  TRUSTED_HOSTS: 'api.example.com',
  TRUSTED_PROXY_CIDRS: '10.2.0.0/16',
  SESSION_COOKIE_DOMAIN: 'example.com',
  SESSION_COOKIE_SAME_SITE: 'lax',
};

test('production security configuration requires explicit HTTPS origins, hosts, proxy and secret', () => {
  assert.throws(() => parseSecurityConfig({ NODE_ENV: 'production' }), /JWT_SECRET/);
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, DATABASE_URL: 'https://db.example.com' }),
    /DATABASE_URL/,
  );
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, CORS_ORIGINS: '' }),
    /CORS_ORIGINS/,
  );
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, TRUSTED_HOSTS: '' }),
    /TRUSTED_HOSTS/,
  );
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, TRUSTED_PROXY_CIDRS: '' }),
    /TRUSTED_PROXY_CIDRS/,
  );
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, CORS_ORIGINS: 'https://*.example.com' }),
    /wildcard|exact origin|Invalid CORS origin/,
  );
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, CORS_ORIGINS: 'http://shop.example.com' }),
    /HTTPS/,
  );
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, TRUSTED_HOSTS: 'api.example.com, *' }),
    /trusted host/i,
  );
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, TRUSTED_PROXY_CIDRS: '10.0.0.0/44' }),
    /proxy/i,
  );
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, REQUIRE_HTTPS: 'false' }),
    /cannot be disabled/,
  );
});

test('production cookie policy is secure, scoped and rejects mismatched domains', () => {
  const config = parseSecurityConfig(validProduction);
  assert.equal(config.requireHttps, true);
  assert.deepEqual(cookieOptions(config), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/api',
    domain: 'example.com',
  });
  assert.deepEqual(cookieOptions(config, '/api/v1/auth'), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/api/v1/auth',
    domain: 'example.com',
  });
  assert.throws(
    () =>
      parseSecurityConfig({
        ...validProduction,
        SESSION_COOKIE_DOMAIN: 'unrelated.example.net',
      }),
    /parent domain/,
  );
  assert.throws(
    () => parseSecurityConfig({ ...validProduction, SESSION_COOKIE_SAME_SITE: 'invalid' }),
    /same.?site/i,
  );
  assert.equal(
    parseSecurityConfig({ ...validProduction, SESSION_COOKIE_SAME_SITE: 'none' }).cookieSameSite,
    'none',
    'SameSite=None is allowed only with the forced production Secure cookie policy',
  );
  assert.throws(
    () =>
      parseSecurityConfig({
        NODE_ENV: 'development',
        SESSION_COOKIE_SAME_SITE: 'none',
      }),
    /HTTPS cookies/,
  );
});

test('development defaults stay local and host/origin matching is exact', () => {
  const config = parseSecurityConfig({ NODE_ENV: 'development' });
  assert.deepEqual(config.corsOrigins, ['http://localhost:3000', 'http://localhost:3001']);
  assert.equal(isAllowedOrigin('http://localhost:3000', config), true);
  assert.equal(isAllowedOrigin('http://localhost:3000.evil.test', config), false);
  assert.equal(isAllowedHost('localhost:4000', config), true);
  assert.equal(isAllowedHost('127.0.0.1:4000', config), true);
  assert.equal(isAllowedHost('evil.example', config), false);
  assert.equal(isAllowedHost(undefined, config), false);
});
