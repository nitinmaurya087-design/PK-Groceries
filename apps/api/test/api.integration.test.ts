import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { hash } from 'bcryptjs';
import { PrismaClient } from '@pk-groceries/database';

const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
let apiProcess: ChildProcess;
const prisma = new PrismaClient();
let base = '';
let customerToken = '';
let adminToken = '';
let customerId = '';
let adminId = '';
let categoryId = '';
let productId = '';
let orderId = '';
const extraOrderIds: string[] = [];
let originalSettings: {
  serviceablePincodes: string[];
  deliveryChargePaise: number;
  minimumOrderPaise: number;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
} | null = null;
const email = `api-test-${suffix}@example.invalid`;
const adminEmail = `api-admin-${suffix}@example.invalid`;
const phoneDigits = `${String(Date.now()).slice(-6)}${String(process.pid % 10000).padStart(4, '0')}`;
const phone = `+91${phoneDigits}`;
const adminPhone = `+92${phoneDigits}`;
type ApiBody = {
  code?: string;
  requestId?: string;
  accessToken?: string;
  refreshToken?: string;
  sessionId?: string;
  name?: string;
  user?: { id: string };
  id?: string;
  totalPaise?: number;
  status?: string;
  added?: string[];
  items?: Array<{ quantity: number }>;
  line1?: string;
  deliveryEnabled?: boolean;
  removed?: boolean;
};

async function request(
  path: string,
  init: RequestInit = {},
  token?: string,
  idempotencyKey?: string,
) {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (init.method === 'POST' && (path === '/v1/orders' || path === '/v1/admin/pos/sales')) {
    headers.set('Idempotency-Key', idempotencyKey ?? randomUUID());
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${base}/api${path}`, { ...init, headers });
  return { response, body: (await response.json().catch(() => null)) as ApiBody | null };
}

before(async () => {
  const portProbe = createServer();
  await new Promise<void>((resolve, reject) =>
    portProbe.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  const address = portProbe.address();
  if (!address || typeof address === 'string')
    throw new Error('Could not allocate integration test port.');
  const port = address.port;
  await new Promise<void>((resolve) => portProbe.close(() => resolve()));
  base = `http://127.0.0.1:${port}`;
  apiProcess = spawn(process.execPath, ['dist/main.js'], {
    env: { ...process.env, API_PORT: String(port) },
    stdio: 'ignore',
  });
  for (let attempt = 0; attempt < 50; attempt++) {
    if (apiProcess.exitCode !== null)
      throw new Error(`API exited during startup (${apiProcess.exitCode}).`);
    try {
      if ((await fetch(`${base}/api/health/ready`)).ok) break;
    } catch {
      /* starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (attempt === 49) throw new Error('API did not become ready for integration tests.');
  }
  originalSettings = await prisma.storeSettings.findUnique({
    where: { id: 1 },
    select: {
      serviceablePincodes: true,
      deliveryChargePaise: true,
      minimumOrderPaise: true,
      pickupEnabled: true,
      deliveryEnabled: true,
    },
  });
});

after(async () => {
  if (originalSettings)
    await prisma.storeSettings.upsert({
      where: { id: 1 },
      update: originalSettings,
      create: { id: 1, ...originalSettings },
    });
  else await prisma.storeSettings.deleteMany({ where: { id: 1 } });
  await prisma.order.deleteMany({
    where: {
      OR: [
        { id: { in: [orderId, ...extraOrderIds].filter(Boolean) } },
        { userId: { in: [customerId, adminId].filter(Boolean) } },
      ],
    },
  });
  if (productId) {
    await prisma.orderItem.deleteMany({ where: { productId } });
    await prisma.cartItem.deleteMany({ where: { productId } });
    await prisma.stockMovement.deleteMany({ where: { productId } });
    await prisma.product.deleteMany({ where: { id: productId } });
  }
  if (categoryId) await prisma.category.deleteMany({ where: { id: categoryId } });
  if (customerId) await prisma.user.deleteMany({ where: { id: customerId } });
  if (adminId) await prisma.user.deleteMany({ where: { id: adminId } });
  await prisma.$disconnect();
  apiProcess?.kill('SIGTERM');
});

test('API integration: registration, admin authorization, categories, stock, cart, pickup order and cancellation', async () => {
  const registered = await request('/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'API Test Customer',
      email,
      phone,
      password: 'test-password-1234',
    }),
  });
  assert.equal(registered.response.status, 201, JSON.stringify(registered.body));
  customerToken = registered.body?.accessToken ?? '';
  customerId = registered.body?.user?.id ?? '';
  assert.ok(customerToken);
  let refreshToken = registered.body?.refreshToken ?? '';
  assert.ok(refreshToken);
  const malformed = await request('/v1/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: 'malformed' }),
  });
  assert.equal(malformed.response.status, 401);
  assert.equal(malformed.body?.code, 'UNAUTHORIZED');
  assert.ok(malformed.body?.requestId);
  assert.equal(malformed.response.headers.get('x-request-id'), malformed.body?.requestId);
  const concurrentRefresh = await Promise.all([
    request('/v1/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) }),
    request('/v1/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) }),
  ]);
  assert.equal(concurrentRefresh.filter((entry) => entry.response.status === 200).length, 1);
  assert.ok(concurrentRefresh.every((entry) => [200, 401, 409].includes(entry.response.status)));
  const winner = concurrentRefresh.find((entry) => entry.response.status === 200);
  assert.ok(winner?.body?.refreshToken);
  const usedRefreshToken = refreshToken;
  refreshToken = winner.body.refreshToken;
  const usedHash = createHash('sha256').update(usedRefreshToken).digest('hex');
  assert.match(usedHash, /^[a-f0-9]{64}$/);
  assert.notEqual(usedHash, usedRefreshToken, 'only the token hash is stored');
  await prisma.sessionRefreshToken.update({
    where: { tokenHash: usedHash },
    data: { usedAt: new Date(Date.now() - 30_000) },
  });
  const reused = await request('/v1/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: usedRefreshToken }),
  });
  assert.equal(reused.response.status, 401);
  assert.equal(
    (await request('/v1/cart', {}, customerToken)).response.status,
    401,
    'reuse must revoke the access-token session',
  );
  const customerLogin = await request('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: email, password: 'test-password-1234' }),
  });
  assert.equal(customerLogin.response.status, 200);
  customerToken = customerLogin.body?.accessToken ?? '';
  const browserLogin = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
    body: JSON.stringify({ identifier: email, password: 'test-password-1234' }),
  });
  assert.equal(browserLogin.status, 200);
  const browserPayload = (await browserLogin.json()) as ApiBody;
  assert.equal(
    browserPayload.accessToken,
    undefined,
    'browser login must not expose a bearer token',
  );
  const sessionCookie = browserLogin.headers.get('set-cookie') ?? '';
  assert.match(sessionCookie, /HttpOnly/i);
  assert.match(sessionCookie, /SameSite=Lax/i);
  const initialAccessCookie = sessionCookie.match(/(?:^|, )pk_session=([^;]+)/)?.[1] ?? '';
  const initialRefreshCookie = sessionCookie.match(/(?:^|, )pk_refresh=([^;]+)/)?.[1] ?? '';
  assert.ok(initialRefreshCookie);
  const csrfRefresh = await fetch(`${base}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { Cookie: `pk_refresh=${initialRefreshCookie}` },
  });
  assert.equal(csrfRefresh.status, 403);
  const browserRefresh = await fetch(`${base}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { Cookie: `pk_refresh=${initialRefreshCookie}`, Origin: 'http://localhost:3000' },
  });
  assert.equal(browserRefresh.status, 200);
  const browserRefreshBody = (await browserRefresh.json()) as ApiBody;
  assert.equal(browserRefreshBody.accessToken, undefined);
  const rotatedCookies = browserRefresh.headers.get('set-cookie') ?? '';
  assert.match(rotatedCookies, /pk_refresh=/);
  const cookieValue = `pk_session=${rotatedCookies.match(/(?:^|, )pk_session=([^;]+)/)?.[1] ?? initialAccessCookie}`;
  const refreshHash = createHash('sha256')
    .update(decodeURIComponent(initialRefreshCookie))
    .digest('hex');
  assert.ok(await prisma.sessionRefreshToken.findUnique({ where: { tokenHash: refreshHash } }));
  const me = await fetch(`${base}/api/v1/auth/me`, { headers: { Cookie: cookieValue } });
  assert.equal(me.status, 200);
  const blockedCsrf = await fetch(`${base}/api/v1/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookieValue },
  });
  assert.equal(blockedCsrf.status, 403);
  const logout = await fetch(`${base}/api/v1/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookieValue, Origin: 'http://localhost:3000' },
  });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie') ?? '', /Expires=Thu, 01 Jan 1970/i);
  const invalid = await request('/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'x', email, phone, password: 'x' }),
  });
  assert.equal(invalid.response.status, 400);

  const denied = await request('/v1/store/settings', {}, customerToken);
  assert.equal(denied.response.status, 403);
  const unauthenticated = await request('/v1/admin/products');
  assert.equal(unauthenticated.response.status, 401);
  const admin = await prisma.user.create({
    data: {
      name: 'API Test Admin',
      email: adminEmail,
      phone: adminPhone,
      passwordHash: await hash('admin-test-password-1234', 10),
      role: 'ADMIN',
    },
  });
  adminId = admin.id;
  const adminLogin = await request('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: adminEmail, password: 'admin-test-password-1234' }),
  });
  assert.equal(adminLogin.response.status, 200);
  adminToken = adminLogin.body?.accessToken ?? '';

  const category = await request(
    '/v1/admin/categories',
    {
      method: 'POST',
      body: JSON.stringify({ name: `Integration ${suffix}`, slug: `integration-${suffix}` }),
    },
    adminToken,
  );
  assert.equal(category.response.status, 201);
  categoryId = category.body?.id ?? '';
  const product = await request(
    '/v1/admin/products',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Integration Product ${suffix}`,
        categoryId,
        sku: `IT-${suffix}`,
        unitLabel: 'each',
        pricePaise: 239,
        stockQty: 4,
        lowStockAt: 1,
      }),
    },
    adminToken,
  );
  assert.equal(product.response.status, 201);
  productId = product.body?.id ?? '';
  await request(
    `/v1/admin/products/${productId}`,
    { method: 'PATCH', body: JSON.stringify({ isDemo: true }) },
    adminToken,
  );
  const demoCartAttempt = await request(
    '/v1/cart/items',
    { method: 'POST', body: JSON.stringify({ productId, quantity: 1 }) },
    customerToken,
  );
  assert.equal(demoCartAttempt.response.status, 400);
  await request(
    `/v1/admin/products/${productId}`,
    { method: 'PATCH', body: JSON.stringify({ isDemo: false }) },
    adminToken,
  );
  const added = await request(
    '/v1/cart/items',
    { method: 'POST', body: JSON.stringify({ productId, quantity: 2 }) },
    customerToken,
  );
  assert.equal(added.response.status, 201);
  const updatedCart = await request(
    '/v1/cart/items',
    { method: 'PATCH', body: JSON.stringify({ productId, quantity: 3 }) },
    customerToken,
  );
  assert.equal(updatedCart.response.status, 200);
  const invalidCart = await request(
    '/v1/cart/items',
    { method: 'PATCH', body: JSON.stringify({ productId, quantity: 5 }) },
    customerToken,
  );
  assert.equal(invalidCart.response.status, 400);
  await request(
    '/v1/cart/items',
    { method: 'PATCH', body: JSON.stringify({ productId, quantity: 2 }) },
    customerToken,
  );
  const missingCheckoutKey = await request(
    '/v1/orders',
    { method: 'POST', body: JSON.stringify({ paymentMethod: 'PAY_AT_STORE' }) },
    customerToken,
    '',
  );
  assert.equal(missingCheckoutKey.response.status, 400);
  const address = await request(
    '/v1/addresses',
    {
      method: 'POST',
      body: JSON.stringify({
        label: 'Test',
        recipient: 'API Test Customer',
        phone,
        line1: '12 Test Road',
        locality: 'Test Locality',
        city: 'Amethi',
        postalCode: '227813',
        isDefault: true,
      }),
    },
    customerToken,
  );
  assert.equal(address.response.status, 201);
  const changedAddress = await request(
    `/v1/addresses/${address.body?.id}`,
    { method: 'PATCH', body: JSON.stringify({ line1: '14 Test Road' }) },
    customerToken,
  );
  assert.equal(changedAddress.body?.line1, '14 Test Road');
  const checkoutKey = randomUUID();
  const placed = await request(
    '/v1/orders',
    { method: 'POST', body: JSON.stringify({ paymentMethod: 'PAY_AT_STORE' }) },
    customerToken,
    checkoutKey,
  );
  assert.equal(placed.response.status, 201);
  orderId = placed.body?.id ?? '';
  assert.equal(placed.body?.totalPaise, 478);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQty, 2);
  const replayedOrder = await request(
    '/v1/orders',
    { method: 'POST', body: JSON.stringify({ paymentMethod: 'PAY_AT_STORE' }) },
    customerToken,
    checkoutKey,
  );
  assert.equal(replayedOrder.response.status, 201);
  assert.equal(replayedOrder.body?.id, orderId);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQty, 2);
  const reusedCheckoutKey = await request(
    '/v1/orders',
    {
      method: 'POST',
      body: JSON.stringify({ paymentMethod: 'PAY_AT_STORE', notes: 'different request' }),
    },
    customerToken,
    checkoutKey,
  );
  assert.equal(reusedCheckoutKey.response.status, 409);
  const canceled = await request(`/v1/orders/${orderId}/cancel`, { method: 'POST' }, customerToken);
  assert.equal(canceled.response.status, 201);
  assert.equal(canceled.body?.status, 'CANCELLED');
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQty, 4);
  const reordered = await request(
    `/v1/orders/${orderId}/reorder`,
    { method: 'POST' },
    customerToken,
  );
  assert.equal(reordered.response.status, 201);
  assert.deepEqual(reordered.body?.added, [`Integration Product ${suffix}`]);
  const cartAfterReorder = await request('/v1/cart', {}, customerToken);
  assert.equal(cartAfterReorder.body?.items?.[0]?.quantity, 2);

  const settingsInvalid = await request(
    '/v1/store/settings',
    {
      method: 'PATCH',
      body: JSON.stringify({
        serviceablePincodes: [],
        deliveryChargePaise: 100,
        minimumOrderPaise: 0,
        pickupEnabled: true,
        deliveryEnabled: true,
      }),
    },
    adminToken,
  );
  assert.equal(settingsInvalid.response.status, 400);
  const settings = await request(
    '/v1/store/settings',
    {
      method: 'PATCH',
      body: JSON.stringify({
        serviceablePincodes: ['227813'],
        deliveryChargePaise: 250,
        minimumOrderPaise: 0,
        pickupEnabled: true,
        deliveryEnabled: true,
      }),
    },
    adminToken,
  );
  assert.equal(settings.response.status, 200);
  assert.equal(settings.body?.deliveryEnabled, true);
  const deliveryAddress = await request(
    `/v1/addresses/${address.body?.id}`,
    { method: 'PATCH', body: JSON.stringify({ postalCode: '100000' }) },
    customerToken,
  );
  assert.equal(deliveryAddress.response.status, 200);
  const notServiceable = await request(
    '/v1/orders',
    {
      method: 'POST',
      body: JSON.stringify({ paymentMethod: 'CASH_ON_DELIVERY', addressId: address.body?.id }),
    },
    customerToken,
  );
  assert.equal(notServiceable.response.status, 400);
  const serviceableAddress = await request(
    `/v1/addresses/${address.body?.id}`,
    { method: 'PATCH', body: JSON.stringify({ postalCode: '227813' }) },
    customerToken,
  );
  assert.equal(serviceableAddress.response.status, 200);
  const deliveryOrder = await request(
    '/v1/orders',
    {
      method: 'POST',
      body: JSON.stringify({ paymentMethod: 'CASH_ON_DELIVERY', addressId: address.body?.id }),
    },
    customerToken,
  );
  assert.equal(deliveryOrder.response.status, 201);
  if (deliveryOrder.body?.id) extraOrderIds.push(deliveryOrder.body.id);
  assert.equal(deliveryOrder.body?.totalPaise, 728);
  const deliveryCanceled = await request(
    `/v1/orders/${deliveryOrder.body?.id}/cancel`,
    { method: 'POST' },
    customerToken,
  );
  assert.equal(deliveryCanceled.response.status, 201);
  const removedAddress = await request(
    `/v1/addresses/${address.body?.id}`,
    { method: 'DELETE' },
    customerToken,
  );
  assert.equal(removedAddress.body?.removed, true);
  const revoked = await request('/v1/admin/products', {}, customerToken);
  assert.equal(revoked.response.status, 403);
  await request(
    '/v1/cart/items',
    { method: 'DELETE', body: JSON.stringify({ productId }) },
    customerToken,
  );
  const beforeConcurrentCheckout = (
    await prisma.product.findUniqueOrThrow({ where: { id: productId } })
  ).stockQty;
  await request(
    '/v1/cart/items',
    { method: 'POST', body: JSON.stringify({ productId, quantity: 1 }) },
    customerToken,
  );
  const concurrentCheckoutKey = randomUUID();
  const concurrentOrders = await Promise.all([
    request(
      '/v1/orders',
      { method: 'POST', body: JSON.stringify({ paymentMethod: 'PAY_AT_STORE' }) },
      customerToken,
      concurrentCheckoutKey,
    ),
    request(
      '/v1/orders',
      { method: 'POST', body: JSON.stringify({ paymentMethod: 'PAY_AT_STORE' }) },
      customerToken,
      concurrentCheckoutKey,
    ),
  ]);
  assert.ok(
    concurrentOrders.every((result) => result.response.status === 201),
    JSON.stringify(
      concurrentOrders.map((result) => ({ status: result.response.status, body: result.body })),
    ),
  );
  assert.equal(concurrentOrders[0].body?.id, concurrentOrders[1].body?.id);
  assert.equal(
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQty,
    beforeConcurrentCheckout - 1,
  );
  const concurrentOrder = concurrentOrders.find((result) => result.response.status === 201);
  if (concurrentOrder?.body?.id) {
    extraOrderIds.push(concurrentOrder.body.id);
    await request(
      `/v1/orders/${concurrentOrder.body.id}/cancel`,
      { method: 'POST' },
      customerToken,
    );
  }
  const profile = await request(
    '/v1/auth/profile',
    { method: 'PATCH', body: JSON.stringify({ name: 'Updated API Customer', email, phone }) },
    customerToken,
  );
  assert.equal(profile.response.status, 200);
  assert.equal(profile.body?.name, 'Updated API Customer');
  const changedContactDenied = await request(
    '/v1/auth/profile',
    {
      method: 'PATCH',
      body: JSON.stringify({
        name: 'Updated API Customer',
        email,
        phone: `${phone.slice(0, -1)}${phone.endsWith('9') ? '8' : '9'}`,
      }),
    },
    customerToken,
  );
  assert.equal(changedContactDenied.response.status, 401);
  const changedContact = await request(
    '/v1/auth/profile',
    {
      method: 'PATCH',
      body: JSON.stringify({
        name: 'Updated API Customer',
        email,
        phone: `${phone.slice(0, -1)}${phone.endsWith('9') ? '8' : '9'}`,
        currentPassword: 'test-password-1234',
      }),
    },
    customerToken,
  );
  assert.equal(changedContact.response.status, 200);
  const extraLogin = await request('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: email, password: 'test-password-1234' }),
  });
  assert.equal(extraLogin.response.status, 200);
  const extraSessionId = extraLogin.body?.sessionId ?? '';
  assert.ok(extraSessionId);
  const expiredLogin = await request('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: email, password: 'test-password-1234' }),
  });
  const expiredSessionId = expiredLogin.body?.sessionId ?? '';
  await prisma.authSession.update({
    where: { id: expiredSessionId },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  const expiredRefresh = await request('/v1/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: expiredLogin.body?.refreshToken }),
  });
  assert.equal(expiredRefresh.response.status, 401);
  assert.equal(
    (await request('/v1/cart', {}, expiredLogin.body?.accessToken)).response.status,
    401,
  );
  const sessions = await request('/v1/auth/sessions', {}, customerToken);
  assert.ok(sessions.response.status === 200);
  const revokeExtra = await request(
    `/v1/auth/sessions/${extraSessionId}`,
    { method: 'DELETE' },
    customerToken,
  );
  assert.equal(revokeExtra.response.status, 200);
  assert.equal((await request('/v1/cart', {}, extraLogin.body?.accessToken)).response.status, 401);
  const passwordChanged = await request(
    '/v1/auth/password',
    {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: 'test-password-1234',
        newPassword: 'changed-test-password-1234',
      }),
    },
    customerToken,
  );
  assert.equal(passwordChanged.response.status, 200);
  const logoutCurrent = await request('/v1/auth/logout', { method: 'POST' }, customerToken);
  assert.equal(logoutCurrent.response.status, 200);
  assert.equal((await request('/v1/cart', {}, customerToken)).response.status, 401);

  const posKey = randomUUID();
  const posBody = { items: [{ productId, quantity: 1 }] };
  const posSale = await request(
    '/v1/admin/pos/sales',
    { method: 'POST', body: JSON.stringify(posBody) },
    adminToken,
    posKey,
  );
  assert.equal(posSale.response.status, 201, JSON.stringify(posSale.body));
  if (posSale.body?.id) extraOrderIds.push(posSale.body.id);
  const stockAfterPos = (await prisma.product.findUniqueOrThrow({ where: { id: productId } }))
    .stockQty;
  const replayedPos = await request(
    '/v1/admin/pos/sales',
    { method: 'POST', body: JSON.stringify(posBody) },
    adminToken,
    posKey,
  );
  assert.equal(replayedPos.response.status, 201);
  assert.equal(replayedPos.body?.id, posSale.body?.id);
  assert.equal(
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQty,
    stockAfterPos,
  );
  const changedPos = await request(
    '/v1/admin/pos/sales',
    {
      method: 'POST',
      body: JSON.stringify({ items: [{ productId, quantity: 2 }] }),
    },
    adminToken,
    posKey,
  );
  assert.equal(changedPos.response.status, 409);
});
