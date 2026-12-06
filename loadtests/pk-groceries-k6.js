import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.API_URL || 'http://127.0.0.1:4000';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 50);
const SIMULATE_PROXY_IPS = __ENV.SIMULATE_PROXY_IPS === 'true';
const MODE = __ENV.K6_MODE || 'load'; // 'smoke' | 'load' | 'throttle'

export const options =
  MODE === 'smoke'
    ? {
        vus: 1,
        duration: '15s',
        thresholds: {
          http_req_failed: ['rate<0.01'],
          http_req_duration: ['p(50)<150', 'p(95)<500', 'p(99)<1000'],
        },
      }
    : MODE === 'throttle'
      ? {
          vus: 10,
          duration: '10s',
          thresholds: {
            'http_reqs{status:429}': ['count>=0'],
          },
        }
      : {
          stages: [
            { duration: '10s', target: Math.min(50, TARGET_VUS) },
            { duration: '20s', target: TARGET_VUS },
            { duration: '5s', target: 0 },
          ],
          thresholds: {
            http_req_failed: ['rate<0.01'],
            http_req_duration: ['p(50)<150', 'p(95)<500', 'p(99)<1000'],
          },
        };

function clientHeaders() {
  if (!SIMULATE_PROXY_IPS) return {};
  const octet3 = ((__VU - 1) % 250) + 1;
  const octet4 = (__ITER % 250) + 1;
  return {
    headers: {
      'X-Forwarded-For': `10.200.${octet3}.${octet4}`,
    },
  };
}

export default function () {
  const params = clientHeaders();

  const health = http.get(`${BASE_URL}/api/health/ready`, params);
  check(health, { 'health 200': (r) => r.status === 200 });

  const config = http.get(`${BASE_URL}/api/v1/store/checkout-config`, params);
  check(config, { 'checkout-config 200': (r) => r.status === 200 });

  const categories = http.get(`${BASE_URL}/api/v1/categories`, params);
  check(categories, { 'categories 200': (r) => r.status === 200 });

  const catalog = http.get(`${BASE_URL}/api/v1/products?page=1&pageSize=24&sort=featured`, params);
  check(catalog, { 'catalog 200': (r) => r.status === 200 });
  const firstSlug = catalog.status === 200 ? catalog.json('items.0.slug') : null;

  if (firstSlug) {
    const detail = http.get(`${BASE_URL}/api/v1/products/${encodeURIComponent(firstSlug)}`, params);
    check(detail, { 'product detail 200': (r) => r.status === 200 });
  }

  const search = http.get(`${BASE_URL}/api/v1/products?q=rice&sort=price_asc`, params);
  check(search, { 'search 200': (r) => r.status === 200 });

  const suggestions = http.get(`${BASE_URL}/api/v1/products/suggestions?q=rice`, params);
  check(suggestions, { 'suggestions 200': (r) => r.status === 200 });

  if (MODE !== 'throttle') {
    sleep(1);
  }
}
