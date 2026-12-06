import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.API_URL || 'http://localhost:4000';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 200);

export const options = {
  stages: [
    { duration: '1m', target: Math.min(50, TARGET_VUS) },
    { duration: '2m', target: Math.min(100, TARGET_VUS) },
    { duration: '3m', target: TARGET_VUS },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(50)<150', 'p(95)<500', 'p(99)<1000'],
  },
};

export default function () {
  const health = http.get(`${BASE_URL}/api/health/ready`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const categories = http.get(`${BASE_URL}/api/v1/categories`);
  check(categories, { 'categories 200': (r) => r.status === 200 });

  const catalog = http.get(`${BASE_URL}/api/v1/products?page=1&pageSize=24&sort=featured`);
  check(catalog, { 'catalog 200': (r) => r.status === 200 });

  const suggestions = http.get(`${BASE_URL}/api/v1/products/suggestions?q=rice`);
  check(suggestions, { 'suggestions 200': (r) => r.status === 200 });

  if (__ENV.TEST_CUSTOMER_EMAIL && __ENV.TEST_CUSTOMER_PASSWORD) {
    const loginRes = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({
        identifier: __ENV.TEST_CUSTOMER_EMAIL,
        password: __ENV.TEST_CUSTOMER_PASSWORD,
      }),
      { headers: { 'Content-Type': 'application/json' } },
    );
    check(loginRes, { 'login 200': (r) => r.status === 200 });
    const token = loginRes.json('accessToken');
    if (token) {
      const authHeaders = {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      };
      check(http.get(`${BASE_URL}/api/v1/cart`, authHeaders), {
        'cart 200': (r) => r.status === 200,
      });
      check(http.get(`${BASE_URL}/api/v1/orders`, authHeaders), {
        'orders 200': (r) => r.status === 200,
      });
    }
  }

  sleep(1);
}
