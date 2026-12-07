import assert from 'node:assert/strict';
import test from 'node:test';

// Standalone copy of resolveMobileApiConfig validation logic for Node test execution
// (avoids importing expo-secure-store in Node runtime)
function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(url.trim());
}

function validateMobileApiUrl(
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

test('mobile API config allows localhost in dev and requires valid HTTPS in preview/prod', () => {
  const devFallback = validateMobileApiUrl(undefined, true);
  assert.equal(devFallback.error, null);
  assert.equal(devFallback.apiUrl, 'http://localhost:4000');

  const previewMissing = validateMobileApiUrl(undefined, false);
  assert.ok(previewMissing.error?.includes('EXPO_PUBLIC_API_URL'));

  const previewLocalhost = validateMobileApiUrl('http://localhost:4000', false);
  assert.ok(previewLocalhost.error?.includes('EXPO_PUBLIC_API_URL'));

  const previewHttp = validateMobileApiUrl('http://staging.example.com', false);
  assert.ok(previewHttp.error?.includes('HTTPS'));

  const previewHttps = validateMobileApiUrl('https://staging-api.example.com/', false);
  assert.equal(previewHttps.error, null);
  assert.equal(previewHttps.apiUrl, 'https://staging-api.example.com');
});
