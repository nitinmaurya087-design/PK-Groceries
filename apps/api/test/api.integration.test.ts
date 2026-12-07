import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { hash } from 'bcryptjs';
import { PrismaClient } from '@pk-groceries/database';
import { pruneExpiredRefreshTokenBatch } from '../src/auth/session-retention';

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
let purchaseProductId = '';
let supplierId = '';
let purchaseOrderId = '';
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
  lines?: Array<{ id: string }>;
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
  headers.set('X-Forwarded-Proto', 'https');
  if (
    init.method === 'POST' &&
    (path === '/v1/orders' || path === '/v1/admin/pos/sales' || path.endsWith('/receive'))
  ) {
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
    env: {
      ...process.env,
      API_PORT: String(port),
      NODE_ENV: 'production',
      DATABASE_URL: process.env.DATABASE_URL,
      CORS_ORIGINS: 'https://shop.example.com,https://admin.example.com',
      TRUSTED_HOSTS: 'localhost,127.0.0.1',
      TRUSTED_PROXY_CIDRS: 'loopback',
      SESSION_COOKIE_SAME_SITE: 'lax',
    },
    stdio: 'ignore',
  });
  for (let attempt = 0; attempt < 50; attempt++) {
    if (apiProcess.exitCode !== null)
      throw new Error(`API exited during startup (${apiProcess.exitCode}).`);
    try {
      if (
        (
          await fetch(`${base}/api/health/ready`, {
            headers: { 'X-Forwarded-Proto': 'https' },
          })
        ).ok
      )
        break;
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
  if (purchaseOrderId) {
    await prisma.supplierPayment.deleteMany({ where: { purchaseOrderId } });
    await prisma.purchaseReturn.deleteMany({ where: { purchaseOrderId } });
    await prisma.purchaseReceipt.deleteMany({ where: { purchaseOrderId } });
    await prisma.purchaseOrder.deleteMany({ where: { id: purchaseOrderId } });
  }
  if (supplierId) await prisma.supplier.deleteMany({ where: { id: supplierId } });
  if (purchaseProductId) {
    await prisma.stockMovement.deleteMany({ where: { productId: purchaseProductId } });
    await prisma.purchaseReceiptLine.deleteMany({ where: { productId: purchaseProductId } });
    await prisma.purchaseOrderLine.deleteMany({ where: { productId: purchaseProductId } });
    await prisma.product.deleteMany({ where: { id: purchaseProductId } });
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
    headers: { 'X-Forwarded-For': '203.0.113.44' },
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
  const createdSession = await prisma.authSession.findUniqueOrThrow({
    where: { id: registered.body?.sessionId },
  });
  assert.equal(createdSession.ipAddress, '203.0.113.44', 'only a trusted proxy controls client IP');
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
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://shop.example.com',
      'X-Forwarded-Proto': 'https',
    },
    body: JSON.stringify({ identifier: email, password: 'test-password-1234' }),
  });
  assert.equal(browserLogin.status, 200);
  const browserPayload = (await browserLogin.json()) as ApiBody;
  assert.equal(
    browserPayload.accessToken,
    undefined,
    'browser login must not expose a bearer token',
  );
  const evilOriginLogin = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://evil.example',
      'X-Forwarded-Proto': 'https',
    },
    body: JSON.stringify({ identifier: email, password: 'test-password-1234' }),
  });
  assert.equal(evilOriginLogin.status, 403);
  const sessionCookie = browserLogin.headers.get('set-cookie') ?? '';
  assert.match(sessionCookie, /HttpOnly/i);
  assert.match(sessionCookie, /SameSite=Lax/i);
  assert.match(sessionCookie, /Secure/i);
  assert.match(sessionCookie, /Path=\/api(?:;|,)/i);
  assert.match(sessionCookie, /Path=\/api\/v1\/auth(?:;|,)/i);
  assert.doesNotMatch(
    sessionCookie,
    /Domain=/i,
    'cookies stay host-only without explicit configuration',
  );
  const initialAccessCookie = sessionCookie.match(/(?:^|, )pk_session=([^;]+)/)?.[1] ?? '';
  const initialRefreshCookie = sessionCookie.match(/(?:^|, )pk_refresh=([^;]+)/)?.[1] ?? '';
  assert.ok(initialRefreshCookie);
  const csrfRefresh = await fetch(`${base}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: {
      Cookie: `pk_refresh=${initialRefreshCookie}`,
      'X-Forwarded-Proto': 'https',
    },
  });
  assert.equal(csrfRefresh.status, 403);
  const browserRefresh = await fetch(`${base}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: {
      Cookie: `pk_refresh=${initialRefreshCookie}`,
      Origin: 'https://shop.example.com',
      'X-Forwarded-Proto': 'https',
    },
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
  const me = await fetch(`${base}/api/v1/auth/me`, {
    headers: { Cookie: cookieValue, 'X-Forwarded-Proto': 'https' },
  });
  assert.equal(me.status, 200);
  const blockedCsrf = await fetch(`${base}/api/v1/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookieValue, 'X-Forwarded-Proto': 'https' },
  });
  assert.equal(blockedCsrf.status, 403);
  const logout = await fetch(`${base}/api/v1/auth/logout`, {
    method: 'POST',
    headers: {
      Cookie: cookieValue,
      Origin: 'https://shop.example.com',
      'X-Forwarded-Proto': 'https',
    },
  });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie') ?? '', /Expires=Thu, 01 Jan 1970/i);
  const deniedOrigin = await fetch(`${base}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: {
      Cookie: `pk_refresh=${initialRefreshCookie}`,
      Origin: 'https://evil.example',
      'X-Forwarded-Proto': 'https',
    },
  });
  assert.equal(deniedOrigin.status, 403);
  const allowedPreflight = await fetch(`${base}/api/health/live`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://shop.example.com',
      'Access-Control-Request-Method': 'GET',
      'X-Forwarded-Proto': 'https',
    },
  });
  assert.equal(
    allowedPreflight.headers.get('access-control-allow-origin'),
    'https://shop.example.com',
  );
  assert.equal(allowedPreflight.headers.get('access-control-allow-credentials'), 'true');
  const rejectedPreflight = await fetch(`${base}/api/health/live`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://evil.example',
      'Access-Control-Request-Method': 'GET',
      'X-Forwarded-Proto': 'https',
    },
  });
  assert.equal(rejectedPreflight.headers.get('access-control-allow-origin'), null);
  const rejectedHostStatus = await new Promise<number>((resolve, reject) => {
    const outbound = httpRequest(
      new URL(`${base}/api/health/live`),
      {
        headers: {
          host: 'evil.example',
          'x-forwarded-host': 'localhost',
          'x-forwarded-proto': 'https',
        },
      },
      (incoming) => {
        incoming.resume();
        resolve(incoming.statusCode ?? 0);
      },
    );
    outbound.once('error', reject);
    outbound.end();
  });
  assert.equal(rejectedHostStatus, 400);
  const httpWithoutTrustedProxyScheme = await fetch(`${base}/api/health/live`);
  assert.equal(httpWithoutTrustedProxyScheme.status, 400);
  assert.equal((await httpWithoutTrustedProxyScheme.json()).code, 'HTTPS_REQUIRED');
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
  const purchasedProduct = await request(
    '/v1/admin/products',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Purchase Test Product ${suffix}`,
        categoryId,
        sku: `PUR-${suffix}`,
        unitLabel: 'each',
        pricePaise: 500,
        stockQty: 0,
        lowStockAt: 1,
      }),
    },
    adminToken,
  );
  assert.equal(purchasedProduct.response.status, 201, JSON.stringify(purchasedProduct.body));
  purchaseProductId = purchasedProduct.body?.id ?? '';
  const supplier = await request(
    '/v1/admin/suppliers',
    {
      method: 'POST',
      body: JSON.stringify({ name: `Test Supplier ${suffix}` }),
    },
    adminToken,
  );
  assert.equal(supplier.response.status, 201, JSON.stringify(supplier.body));
  supplierId = supplier.body?.id ?? '';
  const purchase = await request(
    '/v1/admin/purchases',
    {
      method: 'POST',
      body: JSON.stringify({
        supplierId,
        lines: [{ productId: purchaseProductId, orderedQuantity: 7 }],
      }),
    },
    adminToken,
  );
  assert.equal(purchase.response.status, 201, JSON.stringify(purchase.body));
  purchaseOrderId = purchase.body?.id ?? '';
  const purchaseLineId = purchase.body?.lines?.[0]?.id;
  assert.ok(purchaseLineId);
  const receiptPayload = {
    lines: [
      {
        purchaseOrderLineId: purchaseLineId,
        receivedQuantity: 5,
        damagedQuantity: 1,
        unitCostPaise: 1234,
      },
    ],
  };
  const receiptKey = `receipt-${suffix}-key`;
  const [firstReceipt, concurrentReceipt] = await Promise.all([
    request(
      `/v1/admin/purchases/${purchaseOrderId}/receive`,
      { method: 'POST', body: JSON.stringify(receiptPayload) },
      adminToken,
      receiptKey,
    ),
    request(
      `/v1/admin/purchases/${purchaseOrderId}/receive`,
      { method: 'POST', body: JSON.stringify(receiptPayload) },
      adminToken,
      receiptKey,
    ),
  ]);
  assert.equal(firstReceipt.response.status, 201, JSON.stringify(firstReceipt.body));
  assert.equal(concurrentReceipt.response.status, 201, JSON.stringify(concurrentReceipt.body));
  const receiptReplay = await request(
    `/v1/admin/purchases/${purchaseOrderId}/receive`,
    { method: 'POST', body: JSON.stringify(receiptPayload) },
    adminToken,
    receiptKey,
  );
  assert.equal(receiptReplay.response.status, 201);
  assert.equal(
    (await prisma.product.findUniqueOrThrow({ where: { id: purchaseProductId } })).stockQty,
    4,
  );
  const purchaseLine = await prisma.purchaseOrderLine.findFirstOrThrow({
    where: { purchaseOrderId },
  });
  assert.equal(purchaseLine.receivedQuantity, 5);
  assert.equal(purchaseLine.lastUnitCostPaise, 1234);
  const overReceipt = await request(
    `/v1/admin/purchases/${purchaseOrderId}/receive`,
    {
      method: 'POST',
      body: JSON.stringify({
        lines: [{ purchaseOrderLineId: purchaseLineId, receivedQuantity: 3, unitCostPaise: 1234 }],
      }),
    },
    adminToken,
    `over-${suffix}-key`,
  );
  assert.equal(overReceipt.response.status, 400);
  const receiptConflict = await request(
    `/v1/admin/purchases/${purchaseOrderId}/receive`,
    {
      method: 'POST',
      body: JSON.stringify({
        lines: [{ purchaseOrderLineId: purchaseLineId, receivedQuantity: 1, unitCostPaise: 1234 }],
      }),
    },
    adminToken,
    receiptKey,
  );
  assert.equal(receiptConflict.response.status, 409);

  const customerSupplierDenied = await request('/v1/admin/suppliers', {}, customerToken);
  assert.equal(customerSupplierDenied.response.status, 403);

  const updatedSupplier = await request(
    `/v1/admin/suppliers/${supplierId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ phone: '+919999888877', notes: 'Updated supplier notes' }),
    },
    adminToken,
  );
  assert.equal(updatedSupplier.response.status, 200);
  const supplierDetail = await request(`/v1/admin/suppliers/${supplierId}`, {}, adminToken);
  assert.equal(supplierDetail.response.status, 200);
  assert.equal(supplierDetail.body?.phone, '+919999888877');

  const purchaseDetail = await request(`/v1/admin/purchases/${purchaseOrderId}`, {}, adminToken);
  assert.equal(purchaseDetail.response.status, 200);
  assert.equal(purchaseDetail.body?.movements?.length, 1);

  const partialEditDenied = await request(
    `/v1/admin/purchases/${purchaseOrderId}`,
    { method: 'PATCH', body: JSON.stringify({ notes: 'Should fail' }) },
    adminToken,
  );
  assert.equal(partialEditDenied.response.status, 400);

  const openPo = await request(
    '/v1/admin/purchases',
    {
      method: 'POST',
      body: JSON.stringify({
        supplierId,
        lines: [{ productId: purchaseProductId, orderedQuantity: 2 }],
      }),
    },
    adminToken,
  );
  assert.equal(openPo.response.status, 201);
  const openPoId = openPo.body?.id ?? '';
  const editedOpenPo = await request(
    `/v1/admin/purchases/${openPoId}`,
    { method: 'PATCH', body: JSON.stringify({ notes: 'Edited while open' }) },
    adminToken,
  );
  assert.equal(editedOpenPo.response.status, 200);
  const cancelledPo = await request(
    `/v1/admin/purchases/${openPoId}/cancel`,
    { method: 'POST' },
    adminToken,
  );
  assert.equal(cancelledPo.response.status, 201);
  assert.equal(cancelledPo.body?.status, 'CANCELLED');
  await prisma.purchaseOrder.deleteMany({ where: { id: openPoId } });

  const movementsRes = await request('/v1/admin/inventory/movements', {}, adminToken);
  assert.equal(movementsRes.response.status, 200);
  assert.ok(
    Array.isArray(movementsRes.body) &&
      movementsRes.body.some(
        (m: { productId?: string; reason?: string }) =>
          m.productId === purchaseProductId && m.reason === 'PURCHASE_RECEIPT',
      ),
  );

  const valuationRes = await request('/v1/admin/inventory/valuation', {}, adminToken);
  assert.equal(valuationRes.response.status, 200);
  const valuedItem = valuationRes.body?.items?.find(
    (item: { id?: string }) => item.id === purchaseProductId,
  );
  assert.equal(valuedItem?.lastUnitCostPaise, 1234);
  assert.equal(valuedItem?.valuationPaise, 4 * 1234);

  const purchaseReturn = await request(
    `/v1/admin/purchases/${purchaseOrderId}/returns`,
    {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Damaged batch return',
        lines: [
          {
            purchaseOrderLineId: purchaseLineId,
            quantity: 1,
            unitCostPaise: 1234,
            deductFromStock: true,
          },
        ],
      }),
    },
    adminToken,
  );
  assert.equal(purchaseReturn.response.status, 201, JSON.stringify(purchaseReturn.body));
  assert.equal(
    (await prisma.product.findUniqueOrThrow({ where: { id: purchaseProductId } })).stockQty,
    3,
  );

  const supplierPayment = await request(
    `/v1/admin/suppliers/${supplierId}/payments`,
    {
      method: 'POST',
      body: JSON.stringify({
        purchaseOrderId,
        amountPaise: 2000,
        method: 'UPI',
        reference: `UTR-${suffix}`,
      }),
    },
    adminToken,
  );
  assert.equal(supplierPayment.response.status, 201, JSON.stringify(supplierPayment.body));

  const supplierReports = await request('/v1/admin/suppliers/reports', {}, adminToken);
  assert.equal(supplierReports.response.status, 200);
  const supplierReport = supplierReports.body?.find((r: { id?: string }) => r.id === supplierId);
  assert.equal(supplierReport?.totalReceivedPaise, 5 * 1234);
  assert.equal(supplierReport?.totalReturnedPaise, 1234);
  assert.equal(supplierReport?.totalPaidPaise, 2000);
  assert.equal(supplierReport?.outstandingBalancePaise, 5 * 1234 - 1234 - 2000);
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
  const retentionNow = new Date();
  const longExpiredAt = new Date(retentionNow.getTime() - 91 * 24 * 60 * 60 * 1000);
  const recentExpiredAt = new Date(retentionNow.getTime() - 24 * 60 * 60 * 1000);
  const oldSessionId = randomUUID();
  const recentSessionId = randomUUID();
  const activeSessionId = randomUUID();
  const oldRefresh = `old-${randomUUID()}`;
  const recentRefresh = `recent-${randomUUID()}`;
  const activeRefresh = `active-${randomUUID()}`;
  await prisma.authSession.createMany({
    data: [
      {
        id: oldSessionId,
        familyId: randomUUID(),
        userId: customerId,
        createdAt: longExpiredAt,
        lastUsedAt: longExpiredAt,
        expiresAt: longExpiredAt,
      },
      {
        id: recentSessionId,
        familyId: randomUUID(),
        userId: customerId,
        createdAt: recentExpiredAt,
        lastUsedAt: recentExpiredAt,
        expiresAt: recentExpiredAt,
      },
      {
        id: activeSessionId,
        familyId: randomUUID(),
        userId: customerId,
        expiresAt: new Date(retentionNow.getTime() + 24 * 60 * 60 * 1000),
      },
    ],
  });
  await prisma.sessionRefreshToken.createMany({
    data: [
      {
        tokenHash: createHash('sha256').update(oldRefresh).digest('hex'),
        sessionId: oldSessionId,
        familyId: randomUUID(),
        expiresAt: longExpiredAt,
      },
      {
        tokenHash: createHash('sha256').update(recentRefresh).digest('hex'),
        sessionId: recentSessionId,
        familyId: randomUUID(),
        expiresAt: recentExpiredAt,
      },
      {
        tokenHash: createHash('sha256').update(activeRefresh).digest('hex'),
        sessionId: activeSessionId,
        familyId: randomUUID(),
        expiresAt: new Date(retentionNow.getTime() + 24 * 60 * 60 * 1000),
      },
    ],
  });
  const pruned = await pruneExpiredRefreshTokenBatch(
    prisma,
    retentionNow,
    90 * 24 * 60 * 60 * 1000,
    10,
  );
  assert.equal(pruned, 1);
  assert.ok(
    await prisma.authSession.findUnique({ where: { id: oldSessionId } }),
    'session audit is retained',
  );
  assert.equal(
    await prisma.sessionRefreshToken.findUnique({
      where: { tokenHash: createHash('sha256').update(oldRefresh).digest('hex') },
    }),
    null,
  );
  assert.ok(
    await prisma.sessionRefreshToken.findUnique({
      where: { tokenHash: createHash('sha256').update(recentRefresh).digest('hex') },
    }),
    'recently expired token history remains within retention',
  );
  assert.ok(
    await prisma.sessionRefreshToken.findUnique({
      where: { tokenHash: createHash('sha256').update(activeRefresh).digest('hex') },
    }),
    'active session tokens are never pruned',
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

  const concurrentPosKey = randomUUID();
  const concurrentPosBody = { items: [{ productId, quantity: 1 }] };
  const concurrentPosSales = await Promise.all([
    request(
      '/v1/admin/pos/sales',
      { method: 'POST', body: JSON.stringify(concurrentPosBody) },
      adminToken,
      concurrentPosKey,
    ),
    request(
      '/v1/admin/pos/sales',
      { method: 'POST', body: JSON.stringify(concurrentPosBody) },
      adminToken,
      concurrentPosKey,
    ),
  ]);
  assert.ok(
    concurrentPosSales.every((result) => result.response.status === 201),
    JSON.stringify(concurrentPosSales.map((r) => ({ status: r.response.status, body: r.body }))),
  );
  assert.equal(concurrentPosSales[0].body?.id, concurrentPosSales[1].body?.id);
  if (concurrentPosSales[0].body?.id) extraOrderIds.push(concurrentPosSales[0].body.id);
  assert.equal(
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQty,
    stockAfterPos - 1,
  );

  // POS product search, shift open/close, receipt, and refund
  const posSearch = await request(
    `/v1/admin/pos/products?q=${encodeURIComponent(`IT-${suffix}`)}`,
    {},
    adminToken,
  );
  assert.equal(posSearch.response.status, 200);
  assert.ok(
    Array.isArray(posSearch.body) &&
      posSearch.body.some((p: { id?: string }) => p.id === productId),
  );

  const openedShift = await request(
    '/v1/admin/pos/shifts/open',
    { method: 'POST', body: JSON.stringify({ openingCashPaise: 50000 }) },
    adminToken,
  );
  assert.equal(openedShift.response.status, 201);
  const closedShift = await request(
    '/v1/admin/pos/shifts/close',
    { method: 'POST', body: JSON.stringify({ closingCashPaise: 50000 }) },
    adminToken,
  );
  assert.equal(closedShift.response.status, 201);
  assert.equal(closedShift.body?.status, 'CLOSED');
  await prisma.posShift.deleteMany({ where: { id: openedShift.body?.id } });

  const posReceipt = await request(
    `/v1/admin/pos/sales/${posSale.body?.id}/receipt`,
    {},
    adminToken,
  );
  assert.equal(posReceipt.response.status, 200);
  assert.equal(posReceipt.body?.orderNumber, posSale.body?.orderNumber);

  const stockBeforeRefund = (await prisma.product.findUniqueOrThrow({ where: { id: productId } }))
    .stockQty;
  const refundedPos = await request(
    `/v1/admin/orders/${posSale.body?.id}/refund`,
    {
      method: 'POST',
      body: JSON.stringify({
        amountPaise: posSale.body?.totalPaise,
        reason: 'Customer returned item',
        restockItems: true,
      }),
    },
    adminToken,
  );
  assert.equal(refundedPos.response.status, 201, JSON.stringify(refundedPos.body));
  assert.equal(
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQty,
    stockBeforeRefund + 1,
  );

  // CRM: loyalty & support tickets
  const crmCustomers = await request('/v1/admin/crm/customers', {}, adminToken);
  assert.equal(crmCustomers.response.status, 200);
  assert.ok(
    Array.isArray(crmCustomers.body) &&
      crmCustomers.body.some((c: { id?: string }) => c.id === customerId),
  );

  const loyaltyAward = await request(
    `/v1/admin/crm/customers/${customerId}/loyalty`,
    { method: 'POST', body: JSON.stringify({ points: 25, reason: 'Welcome bonus' }) },
    adminToken,
  );
  assert.equal(loyaltyAward.response.status, 201);
  await prisma.loyaltyTransaction.deleteMany({ where: { userId: customerId } });

  const adminLoginForTicket = await request('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: email, password: 'changed-test-password-1234' }),
  });
  const freshCustomerToken = adminLoginForTicket.body?.accessToken ?? '';
  const ticket = await request(
    '/v1/crm/tickets',
    {
      method: 'POST',
      body: JSON.stringify({ subject: 'Order question', message: 'Where is my pickup?' }),
    },
    freshCustomerToken,
  );
  assert.equal(ticket.response.status, 201);
  const updatedTicket = await request(
    `/v1/admin/crm/tickets/${ticket.body?.id}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status: 'RESOLVED', staffNotes: 'Ready at counter' }),
    },
    adminToken,
  );
  assert.equal(updatedTicket.response.status, 200);
  assert.equal(updatedTicket.body?.status, 'RESOLVED');
  await prisma.supportTicket.deleteMany({ where: { id: ticket.body?.id } });

  // Coupons: create and validate
  const couponCode = `SAVE${suffix.slice(-6).toUpperCase()}`;
  const createdCoupon = await request(
    '/v1/admin/coupons',
    {
      method: 'POST',
      body: JSON.stringify({
        code: couponCode,
        discountType: 'PERCENT',
        discountValue: 10,
        minOrderPaise: 1000,
      }),
    },
    adminToken,
  );
  assert.equal(createdCoupon.response.status, 201);
  const validatedCoupon = await request(
    '/v1/coupons/validate',
    { method: 'POST', body: JSON.stringify({ code: couponCode, subtotalPaise: 5000 }) },
    freshCustomerToken,
  );
  assert.equal(validatedCoupon.response.status, 200);
  assert.equal(validatedCoupon.body?.discountPaise, 500);
  await prisma.coupon.deleteMany({ where: { id: createdCoupon.body?.id } });

  // Catalog suggestions & sorting
  const suggestions = await request(
    `/v1/products/suggestions?q=${encodeURIComponent(`IT-${suffix}`)}`,
  );
  assert.equal(suggestions.response.status, 200);
  assert.ok(
    Array.isArray(suggestions.body) &&
      suggestions.body.some((p: { id?: string }) => p.id === productId),
  );

  const sortedCatalog = await request('/v1/products?sort=price_asc&inStock=true');
  assert.equal(sortedCatalog.response.status, 200);
  assert.ok(Array.isArray(sortedCatalog.body?.items));

  // Wishlist add / list / remove
  const addedWishlist = await request(
    '/v1/wishlist',
    { method: 'POST', body: JSON.stringify({ productId }) },
    freshCustomerToken,
  );
  assert.equal(addedWishlist.response.status, 201);
  const wishlistList = await request('/v1/wishlist', {}, freshCustomerToken);
  assert.equal(wishlistList.response.status, 200);
  assert.ok(
    Array.isArray(wishlistList.body) &&
      wishlistList.body.some((w: { productId?: string }) => w.productId === productId),
  );
  const removedWishlist = await request(
    `/v1/wishlist/${productId}`,
    { method: 'DELETE' },
    freshCustomerToken,
  );
  assert.equal(removedWishlist.response.status, 200);

  // Payment methods & unconfigured gateway guard
  const paymentMethods = await request('/v1/payments/methods');
  assert.equal(paymentMethods.response.status, 200);
  assert.equal(paymentMethods.body?.razorpay, false);

  const unconfiguredRazorpay = await request(
    '/v1/payments/razorpay/create-order',
    { method: 'POST', body: JSON.stringify({ orderId: posSale.body?.id }) },
    freshCustomerToken,
  );
  assert.equal(unconfiguredRazorpay.response.status, 503);

  // Notifications & Admin reports / staff / audit logs
  const myNotifications = await request('/v1/notifications', {}, freshCustomerToken);
  assert.equal(myNotifications.response.status, 200);
  assert.ok(Array.isArray(myNotifications.body));

  const outboxRes = await request('/v1/admin/notifications/outbox', {}, adminToken);
  assert.equal(outboxRes.response.status, 200);

  const staffList = await request('/v1/admin/staff', {}, adminToken);
  assert.equal(staffList.response.status, 200);
  assert.ok(Array.isArray(staffList.body) && staffList.body.length >= 1);

  const auditLogs = await request('/v1/admin/audit-logs', {}, adminToken);
  assert.equal(auditLogs.response.status, 200);

  const readinessRes = await request('/v1/admin/config-readiness', {}, adminToken);
  assert.equal(readinessRes.response.status, 200);
  assert.ok(Array.isArray(readinessRes.body) && readinessRes.body.length === 11);
  const customerReadinessRes = await request('/v1/admin/config-readiness', {}, freshCustomerToken);
  assert.equal(customerReadinessRes.response.status, 403);

  const productReport = await request('/v1/admin/reports/products', {}, adminToken);
  assert.equal(productReport.response.status, 200);
  const refundReport = await request('/v1/admin/reports/refunds', {}, adminToken);
  assert.equal(refundReport.response.status, 200);

  // Invoice PDF: admin access, customer isolation, and incomplete GST guard
  const adminInvoiceRes = await fetch(
    `${base}/api/v1/admin/orders/${posSale.body?.id}/invoice.pdf`,
    {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Forwarded-Proto': 'https' },
    },
  );
  assert.equal(adminInvoiceRes.status, 200);
  assert.equal(adminInvoiceRes.headers.get('content-type'), 'application/pdf');
  const invoiceBytes = await adminInvoiceRes.text();
  assert.ok(invoiceBytes.startsWith('%PDF-1.4'));

  const gstBlockedRes = await fetch(
    `${base}/api/v1/admin/orders/${posSale.body?.id}/invoice.pdf?gst=true`,
    { headers: { Authorization: `Bearer ${adminToken}`, 'X-Forwarded-Proto': 'https' } },
  );
  assert.equal(gstBlockedRes.status, 409);

  const crossCustomerInvoiceRes = await fetch(
    `${base}/api/v1/orders/${posSale.body?.id}/invoice.pdf`,
    {
      headers: { Authorization: `Bearer ${freshCustomerToken}`, 'X-Forwarded-Proto': 'https' },
    },
  );
  assert.equal(crossCustomerInvoiceRes.status, 404);

  // Catalogue import & duplicate SKU rejection
  const importSku = `IMP-${suffix}`;
  const importRes = await request(
    '/v1/admin/products/import',
    {
      method: 'POST',
      body: JSON.stringify({
        rows: [
          {
            name: `Imported Item ${suffix}`,
            sku: importSku,
            categorySlug: `integration-${suffix}`,
            pricePaise: 2500,
            stockQty: 3,
            unitLabel: '1 kg',
          },
        ],
      }),
    },
    adminToken,
  );
  assert.equal(importRes.response.status, 201, JSON.stringify(importRes.body));
  assert.equal(importRes.body?.importedCount, 1);

  const duplicateImportRes = await request(
    '/v1/admin/products/import',
    {
      method: 'POST',
      body: JSON.stringify({
        rows: [
          {
            name: `Duplicate Item ${suffix}`,
            sku: importSku,
            categorySlug: `integration-${suffix}`,
            pricePaise: 2500,
            stockQty: 1,
            unitLabel: '1 kg',
          },
        ],
      }),
    },
    adminToken,
  );
  assert.equal(duplicateImportRes.response.status, 409);

  const invalidImportPrice = await request(
    '/v1/admin/products/import',
    {
      method: 'POST',
      body: JSON.stringify({
        rows: [
          {
            name: `Bad Price ${suffix}`,
            sku: `BAD-P-${suffix}`,
            categorySlug: `integration-${suffix}`,
            pricePaise: -10,
            unitLabel: '1 kg',
          },
        ],
      }),
    },
    adminToken,
  );
  assert.equal(invalidImportPrice.response.status, 400);

  const invalidImportImage = await request(
    '/v1/admin/products/import',
    {
      method: 'POST',
      body: JSON.stringify({
        rows: [
          {
            name: `Bad Image ${suffix}`,
            sku: `BAD-I-${suffix}`,
            categorySlug: `integration-${suffix}`,
            pricePaise: 1000,
            imageUrl: 'not-a-valid-url',
            unitLabel: '1 kg',
          },
        ],
      }),
    },
    adminToken,
  );
  assert.equal(invalidImportImage.response.status, 400);

  const missingCategoryImport = await request(
    '/v1/admin/products/import',
    {
      method: 'POST',
      body: JSON.stringify({
        rows: [
          {
            name: `Missing Cat ${suffix}`,
            sku: `BAD-C-${suffix}`,
            categorySlug: 'nonexistent-category-slug',
            pricePaise: 1000,
            unitLabel: '1 kg',
          },
        ],
      }),
    },
    adminToken,
  );
  assert.equal(missingCategoryImport.response.status, 400);

  const importedProdId = importRes.body?.products?.[0]?.id;
  if (importedProdId) {
    await prisma.stockMovement.deleteMany({ where: { productId: importedProdId } });
    await prisma.product.deleteMany({ where: { id: importedProdId } });
  }

  // Free delivery threshold settings save & checkout calculation
  const freeDeliverySettings = await request(
    '/v1/store/settings',
    {
      method: 'PATCH',
      body: JSON.stringify({
        serviceablePincodes: ['227813'],
        deliveryChargePaise: 3000,
        minimumOrderPaise: 5000,
        freeDeliveryAbovePaise: 10000,
        estimatedDeliveryText: 'Same day 6 AM - 10 PM',
        pickupEnabled: true,
        deliveryEnabled: true,
      }),
    },
    adminToken,
  );
  assert.equal(freeDeliverySettings.response.status, 200);
  const checkoutConfigRes = await request('/v1/store/checkout-config');
  assert.equal(checkoutConfigRes.response.status, 200);
  assert.equal(checkoutConfigRes.body?.freeDeliveryAbovePaise, 10000);

  // Product variants: create variant, add to cart, checkout, verify variant stock deduction & cancel restock
  const variantRes = await request(
    `/v1/admin/products/${productId}/variants`,
    {
      method: 'POST',
      body: JSON.stringify({
        name: '500 g',
        sku: `VAR-${suffix}`,
        pricePaise: 5500,
        stockQty: 4,
      }),
    },
    adminToken,
  );
  assert.equal(variantRes.response.status, 201, JSON.stringify(variantRes.body));
  const variantId = variantRes.body?.id ?? '';

  const variantCart = await request(
    '/v1/cart/items',
    { method: 'POST', body: JSON.stringify({ productId, variantId, quantity: 2 }) },
    freshCustomerToken,
  );
  assert.equal(variantCart.response.status, 201);

  const variantOrder = await request(
    '/v1/orders',
    { method: 'POST', body: JSON.stringify({ paymentMethod: 'PAY_AT_STORE' }) },
    freshCustomerToken,
    `var-order-${suffix}`,
  );
  assert.equal(variantOrder.response.status, 201, JSON.stringify(variantOrder.body));
  assert.equal(variantOrder.body?.subtotalPaise, 11000);
  if (variantOrder.body?.id) extraOrderIds.push(variantOrder.body.id);
  assert.equal(
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stockQty,
    2,
  );
  const cancelledVarOrder = await request(
    `/v1/orders/${variantOrder.body?.id}/cancel`,
    { method: 'POST' },
    freshCustomerToken,
  );
  assert.equal(cancelledVarOrder.response.status, 201);
  assert.equal(
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stockQty,
    4,
  );

  // Product image upload & retrieval
  const tinyPngBase64 = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
  ]).toString('base64');
  const uploadedImage = await request(
    `/v1/admin/products/${productId}/images`,
    {
      method: 'POST',
      body: JSON.stringify({ mimeType: 'image/png', base64Data: tinyPngBase64, isPrimary: true }),
    },
    adminToken,
  );
  assert.equal(uploadedImage.response.status, 201, JSON.stringify(uploadedImage.body));
  const imageUrl: string = uploadedImage.body?.url ?? '';
  assert.ok(imageUrl.startsWith('/api/v1/uploads/products/'));
  const fetchedImg = await fetch(`${base}${imageUrl}`, {
    headers: { 'X-Forwarded-Proto': 'https' },
  });
  assert.equal(fetchedImg.status, 200);
  assert.equal(fetchedImg.headers.get('content-type'), 'image/png');
  const deletedImg = await request(
    `/v1/admin/products/${productId}/images/${uploadedImage.body?.id}`,
    { method: 'DELETE' },
    adminToken,
  );
  assert.equal(deletedImg.response.status, 200);

  // Notification metrics & push token registration
  const pushReg = await request(
    '/v1/notifications/push-token',
    {
      method: 'POST',
      body: JSON.stringify({ token: `ExponentPushToken[${suffix}]`, platform: 'ANDROID' }),
    },
    freshCustomerToken,
  );
  assert.equal(pushReg.response.status, 201);
  const notifMetrics = await request('/v1/admin/notifications/metrics', {}, adminToken);
  assert.equal(notifMetrics.response.status, 200);
  assert.ok(typeof notifMetrics.body?.deadLettered === 'number');
});
