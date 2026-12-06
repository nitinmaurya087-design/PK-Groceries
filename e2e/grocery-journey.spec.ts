import { expect, test, type Page } from '@playwright/test';
import { PrismaClient } from '../packages/database/src';

const prisma = new PrismaClient();
const runId = `${Date.now()}${process.pid}`;
const productName = `Browser Test Grocery ${runId}`;
const categorySlug = `browser-test-${runId}`;
const sku = `E2E-${runId}`;
const supplierName = `E2E Supplier ${runId}`;
const couponCode = `E2E${runId.slice(-6)}`;
const email = `browser-${runId}@example.invalid`;
const phone = `+91${String(Date.now()).slice(-10)}`;
let originalSettings: {
  serviceablePincodes: string[];
  deliveryChargePaise: number;
  minimumOrderPaise: number;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
} | null = null;

test.beforeAll(async () => {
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

async function changeStatus(page: Page, status: string) {
  const card = page.locator('.order-card').filter({ hasText: productName });
  await card.locator('select').selectOption(status);
  await card.getByRole('button', { name: 'Save status' }).click();
  await expect(card.locator('.tag')).toContainText(status.replaceAll('_', ' '));
}

test.afterAll(async () => {
  if (originalSettings)
    await prisma.storeSettings.upsert({
      where: { id: 1 },
      update: originalSettings,
      create: { id: 1, ...originalSettings },
    });
  else await prisma.storeSettings.deleteMany({ where: { id: 1 } });
  const supplier = await prisma.supplier.findFirst({ where: { name: supplierName } });
  if (supplier) {
    const purchaseIds = (
      await prisma.purchaseOrder.findMany({
        where: { supplierId: supplier.id },
        select: { id: true },
      })
    ).map((row) => row.id);
    await prisma.purchaseReceipt.deleteMany({ where: { purchaseOrderId: { in: purchaseIds } } });
    await prisma.purchaseOrder.deleteMany({ where: { id: { in: purchaseIds } } });
    await prisma.supplier.delete({ where: { id: supplier.id } });
  }
  const customer = await prisma.user.findUnique({ where: { email } });
  if (customer) {
    await prisma.order.deleteMany({ where: { userId: customer.id } });
    await prisma.user.delete({ where: { id: customer.id } });
  }
  await prisma.order.deleteMany({ where: { channel: 'POS', items: { some: { sku } } } });
  await prisma.coupon.deleteMany({ where: { code: couponCode } });
  const product = await prisma.product.findUnique({ where: { sku } });
  if (product) {
    await prisma.stockMovement.deleteMany({ where: { productId: product.id } });
    await prisma.product.delete({ where: { id: product.id } });
  }
  await prisma.category.deleteMany({ where: { slug: categorySlug } });
  await prisma.$disconnect();
});

test('admin and customer can manage stock, buy verified goods, track order, and record POS sale', async ({
  page,
  browser,
}) => {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  expect(adminEmail, 'Set ADMIN_EMAIL in the ignored .env file').toBeTruthy();
  expect(adminPassword, 'Set ADMIN_PASSWORD in the ignored .env file').toBeTruthy();
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await admin.goto('http://localhost:3001/login');
  await admin.getByLabel('Email or phone').fill(adminEmail!);
  await admin.getByLabel('Password').fill(adminPassword!);
  await admin.getByRole('button', { name: 'Sign in' }).click();
  await expect(admin).toHaveURL(/dashboard/);
  expect(
    (await adminContext.cookies()).some(
      (cookie) => cookie.name === 'pk_session' && cookie.httpOnly,
    ),
  ).toBe(true);
  expect(await admin.evaluate(() => sessionStorage.getItem('pk-admin-token'))).toBeNull();

  await admin.goto('http://localhost:3001/settings');
  await expect(admin.getByRole('heading', { name: 'Delivery and pickup' })).toBeVisible();
  await expect(admin.getByRole('button', { name: 'Save store settings' })).toBeVisible();
  await admin.goto('http://localhost:3001/products');
  await admin.getByLabel('Category name').fill(`Browser ${runId}`);
  await admin.getByLabel('URL slug').fill(categorySlug);
  await admin.getByRole('button', { name: 'Create category' }).click();
  await expect(admin.getByText(`Browser ${runId}`, { exact: true }).last()).toBeVisible();
  const categoryRow = admin.locator('.admin-product').filter({ hasText: `Browser ${runId}` });
  await categoryRow.getByRole('button', { name: 'Deactivate' }).click();
  await expect(categoryRow).toContainText('Inactive');
  await categoryRow.getByRole('button', { name: 'Activate' }).click();
  await expect(categoryRow).toContainText('Active');
  await admin.getByLabel('Product name').fill(productName);
  await admin
    .locator('form.product-form')
    .first()
    .locator('select')
    .selectOption({ label: `Browser ${runId}` });
  await admin.getByLabel('SKU', { exact: true }).fill(sku);
  await admin.getByLabel('Price (INR)').fill('12.34');
  await admin.getByLabel('Unit label').fill('pack');
  await admin.getByLabel('Low-stock threshold').fill('5');
  await admin.getByLabel('Opening stock').fill('1');
  await admin.getByRole('button', { name: 'Create product' }).click();
  await expect(admin.getByText(productName, { exact: true }).first()).toBeVisible();

  await admin.goto('http://localhost:3001/inventory');
  const inventoryCard = admin.locator('.admin-product').filter({ hasText: productName });
  await inventoryCard.getByLabel('Stock change').fill('4');
  await inventoryCard.getByLabel('Adjustment reason').fill('E2E verification');
  await inventoryCard.getByRole('button', { name: 'Adjust' }).click();
  await expect(admin.getByRole('status')).toContainText('stock adjustment saved');

  await admin.goto('http://localhost:3001/purchases');
  await admin.getByLabel('Supplier name').fill(supplierName);
  await admin.getByRole('button', { name: 'Save supplier' }).click();
  await expect(admin.getByRole('status')).toContainText('Supplier saved');
  await admin.getByLabel('Supplier', { exact: true }).selectOption({ label: supplierName });
  await admin.getByLabel('Product').selectOption({ label: `${productName} · ${sku}` });
  await admin.getByLabel('Ordered quantity').fill('3');
  await admin.getByRole('button', { name: 'Create order' }).click();
  const purchaseCard = admin
    .locator('.admin-product')
    .filter({ hasText: 'PO-' })
    .filter({ hasText: productName });
  await expect(purchaseCard).toContainText('received 0/3');
  await purchaseCard.getByLabel('Received quantity').fill('1');
  await purchaseCard.getByLabel('Damaged quantity').fill('0');
  await purchaseCard.getByLabel('Actual unit cost in paise').fill('95');
  await purchaseCard.getByRole('button', { name: 'Record receipt' }).click();
  await expect(purchaseCard).toContainText('received 1/3');
  await expect(purchaseCard).toContainText('PARTIALLY_RECEIVED');
  await purchaseCard.getByLabel('Received quantity').fill('2');
  await purchaseCard.getByLabel('Damaged quantity').fill('1');
  await purchaseCard.getByLabel('Actual unit cost in paise').fill('99');
  await purchaseCard.getByRole('button', { name: 'Record receipt' }).click();
  await expect(purchaseCard).toContainText('received 3/3');
  await expect(purchaseCard).toContainText('RECEIVED');
  expect((await prisma.product.findUniqueOrThrow({ where: { sku } })).stockQty).toBe(7);

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Browser Test Customer');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mobile number').fill(phone);
  await page.getByLabel('Password').fill('browser-test-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/cart/);
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === 'pk_session' && cookie.httpOnly,
    ),
  ).toBe(true);
  expect(await page.evaluate(() => sessionStorage.getItem('pk-customer-token'))).toBeNull();
  const browserRefresh = await page.evaluate(async () => {
    const response = await fetch('http://localhost:4000/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
    const body = await response.json();
    return { status: response.status, hasBearer: 'accessToken' in body };
  });
  expect(browserRefresh).toEqual({ status: 200, hasBearer: false });
  await page.goto('/account');
  await page.getByLabel('Name').fill('Browser Account Updated');
  await page.getByRole('button', { name: 'Save account details' }).click();
  await expect(page.getByRole('status')).toContainText('Account details saved');
  await expect(page.getByText('This device')).toBeVisible();
  await page.goto('/account/addresses');
  await page.getByPlaceholder('Label, e.g. Home').fill('E2E Home');
  await page.getByPlaceholder('e.g. Karan Kamal').fill('Browser Test Customer');
  await page.getByPlaceholder('Mobile number with country code').fill(phone);
  await page.getByPlaceholder('House / street').fill('101 Test Market Road');
  await page.getByPlaceholder('Locality').fill('Test Locality');
  await page.getByPlaceholder('City').fill('Amethi');
  await page.getByPlaceholder('6-digit pincode').fill('227813');
  await page.getByRole('button', { name: 'Save address' }).click();
  await expect(page.getByText(/E2E Home/)).toBeVisible();
  await page.goto(`/search?q=${encodeURIComponent(productName)}`);
  await page.getByRole('link', { name: productName }).click();
  await expect(page.getByRole('heading', { name: productName, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save to wishlist' }).click();
  await expect(page.getByRole('status')).toContainText('Saved to your wishlist');
  await page.goto('/wishlist');
  await expect(page.getByRole('link', { name: productName })).toBeVisible();
  await page.goto(`/search?q=${encodeURIComponent(productName)}`);
  await page.getByRole('link', { name: productName }).click();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByRole('status')).toContainText('Added to your cart');
  await page.goto('/cart');
  await page.getByRole('link', { name: 'Continue to checkout' }).click();
  await page.getByRole('button', { name: 'Place pickup order' }).click();
  await expect(page).toHaveURL(/\/orders\//);
  await expect(page.getByRole('heading', { name: /Order PK-/ })).toBeVisible();

  await page.goto('/account/support');
  await expect(page.getByText(/Order PK-.*placed/)).toBeVisible();
  await page.getByLabel('Subject').fill(`E2E Ticket ${runId}`);
  await page.getByLabel('Message').fill('Testing support ticket submission');
  await page.getByRole('button', { name: 'Submit ticket' }).click();
  await expect(page.getByRole('status')).toContainText('Support ticket submitted');

  await admin.goto('http://localhost:3001/orders');
  const card = admin.locator('.order-card').filter({ hasText: productName });
  await expect(card).toBeVisible();
  await changeStatus(admin, 'CONFIRMED');
  await changeStatus(admin, 'PACKING');
  await changeStatus(admin, 'READY_FOR_PICKUP');
  await expect(card).toContainText('PENDING');

  await admin.goto('http://localhost:3001/pos');
  const posCard = admin.locator('.admin-product').filter({ hasText: productName });
  await posCard.getByRole('button', { name: '+' }).click();
  await admin.getByRole('button', { name: 'Record cash sale' }).click();
  await expect(admin.getByRole('status')).toContainText('Sale recorded');

  await admin.goto('http://localhost:3001/coupons');
  await admin.getByLabel('Coupon code').fill(couponCode);
  await admin.getByLabel('Discount value').fill('15');
  await admin.getByRole('button', { name: 'Create coupon' }).click();
  await expect(admin.getByRole('status')).toContainText('Coupon created');

  await admin.goto('http://localhost:3001/crm');
  const ticketCard = admin.locator('.admin-product').filter({ hasText: `E2E Ticket ${runId}` });
  await expect(ticketCard).toBeVisible();
  await ticketCard.getByRole('button', { name: 'Resolve' }).click();
  await expect(admin.getByRole('status')).toContainText('Support ticket updated');

  await admin.goto('http://localhost:3001/reports');
  await expect(admin.getByRole('heading', { name: 'Store reports' })).toBeVisible();

  await admin.goto('http://localhost:3001/staff');
  await expect(admin.getByRole('heading', { name: /Staff, audit/ })).toBeVisible();
  await adminContext.close();
});
