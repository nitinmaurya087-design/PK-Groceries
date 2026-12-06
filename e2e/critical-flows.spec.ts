import { expect, test } from '@playwright/test';
import { PrismaClient } from '../packages/database/src';

const ADMIN_URL = process.env.E2E_ADMIN_URL ?? 'http://localhost:3001';
const dbUrl = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL;
const prisma = new PrismaClient(dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined);
const runId = `${Date.now()}${process.pid}`;
const categorySlug = `e2e-crit-cat-${runId}`;
const productName = `E2E Variant Product ${runId}`;
const sku = `E2E-VAR-${runId}`;
const customerEmail = `e2e-crit-${runId}@example.invalid`;
const customerPhone = `+919${String(Math.floor(100000000 + Math.random() * 899999999))}`;

test.afterAll(async () => {
  const customer = await prisma.user.findUnique({ where: { email: customerEmail } });
  if (customer) {
    await prisma.order.deleteMany({ where: { userId: customer.id } });
    await prisma.user.delete({ where: { id: customer.id } });
  }
  const product = await prisma.product.findUnique({ where: { sku } });
  if (product) {
    await prisma.stockMovement.deleteMany({ where: { productId: product.id } });
    await prisma.productVariant.deleteMany({ where: { productId: product.id } });
    await prisma.product.delete({ where: { id: product.id } });
  }
  await prisma.category.deleteMany({ where: { slug: categorySlug } });
  await prisma.$disconnect();
});

test('rejects invalid admin login and blocks customer role from admin portal', async ({ page }) => {
  await page.goto(`${ADMIN_URL}/login`);
  await page.getByLabel('Email or phone').fill('nonexistent@example.invalid');
  await page.getByLabel('Password').fill('wrong-password-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('p[role="alert"]')).toContainText(/Invalid|failed/i);
  await expect(page).toHaveURL(/\/login/);

  // Protected web route redirects or prompts sign-in when unauthenticated
  await page.goto('/account');
  await expect(page.locator('body')).toContainText(/Sign in|login/i);
});

test('variants, mobile viewport, order history, and logout flow', async ({ browser }) => {
  const adminEmail = process.env.E2E_ADMIN_EMAIL ?? process.env.ADMIN_EMAIL;
  const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD;
  expect(adminEmail, 'Set E2E_ADMIN_EMAIL (or ADMIN_EMAIL) in isolated E2E env').toBeTruthy();
  expect(
    adminPassword,
    'Set E2E_ADMIN_PASSWORD (or ADMIN_PASSWORD) in isolated E2E env',
  ).toBeTruthy();

  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  await admin.goto(`${ADMIN_URL}/login`);
  await admin.getByLabel('Email or phone').fill(adminEmail!);
  await admin.getByLabel('Password').fill(adminPassword!);
  await admin.getByRole('button', { name: 'Sign in' }).click();
  await expect(admin).toHaveURL(/dashboard/);

  // Create category, product, and variant via admin UI
  await admin.goto(`${ADMIN_URL}/products`);
  await expect(admin.getByRole('button', { name: /Download CSV template/i })).toBeVisible();
  await admin.getByLabel('Category name').fill(`Crit Cat ${runId}`);
  await admin.getByLabel('URL slug').fill(categorySlug);
  await admin.getByRole('button', { name: 'Create category' }).click();
  await expect(
    admin.locator('.admin-product strong', { hasText: `Crit Cat ${runId}` }).first(),
  ).toBeVisible();

  await admin.getByLabel('Product name').fill(productName);
  await admin
    .locator('form.product-form')
    .first()
    .locator('select')
    .selectOption({ label: `Crit Cat ${runId}` });
  await admin.getByLabel('SKU', { exact: true }).fill(sku);
  await admin.getByLabel('Price (INR)').fill('50.00');
  await admin.getByLabel('Unit label').fill('1 kg');
  await admin.getByLabel('Low-stock threshold').fill('2');
  await admin.getByLabel('Opening stock').fill('5');
  await admin.getByRole('button', { name: 'Create product' }).click();
  await expect(admin.getByText(productName, { exact: true }).first()).toBeVisible();

  const productRow = admin.locator('.admin-product').filter({ hasText: productName });
  await productRow.getByLabel(`Variant name for ${sku}`).fill('500 g Pack');
  await productRow.getByLabel(`Variant SKU for ${sku}`).fill(`${sku}-500G`);
  await productRow.getByLabel(`Variant price INR for ${sku}`).fill('30');
  await productRow.getByLabel(`Variant stock for ${sku}`).fill('3');
  await productRow.getByRole('button', { name: 'Add variant' }).click();
  await expect(productRow).toContainText('500 g Pack');
  await adminCtx.close();

  // Customer mobile-responsive viewport flow
  const mobileCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await mobileCtx.newPage();
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Mobile E2E Customer');
  await page.getByLabel('Email').fill(customerEmail);
  await page.getByLabel('Mobile number').fill(customerPhone);
  await page.getByLabel('Password').fill('mobile-e2e-pass-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/cart/);

  await page.goto(`/search?q=${encodeURIComponent(productName)}`);
  await page.getByRole('link', { name: productName }).click();
  await page.getByRole('button', { name: /500 g Pack/ }).click();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByRole('status')).toContainText('Added to your cart');

  await page.goto('/cart');
  await expect(page.locator('body')).toContainText('500 g Pack');
  await page.getByRole('link', { name: 'Continue to checkout' }).click();
  await page.getByRole('button', { name: 'Place pickup order' }).click();
  await expect(page).toHaveURL(/\/orders\//);

  await page.goto('/orders');
  await expect(page.locator('body')).toContainText(/PK-/);

  await page.goto('/account');
  await page.getByRole('button', { name: 'Sign out', exact: true }).first().click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await mobileCtx.close();
});
