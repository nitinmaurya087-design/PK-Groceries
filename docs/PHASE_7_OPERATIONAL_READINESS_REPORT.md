# PK Groceries — Phase 7: Operational Readiness & Owner Onboarding Report

Date: 2026-12-07  
Branch: `release/staging-free-launch` (PR #1 `OPEN`, not merged to `main`)  
Budget Spent: `₹0`

---

## 1. APK Installation Readiness

- **Build Verified:** `fde1a9ef-015f-48ba-8e34-83efe4b4e18c` (`FINISHED`, `94,183,647` bytes) — no duplicate APK build created.
- **Download URL:** `https://expo.dev/artifacts/eas/Z9RXvj0kyEP8vYrwoHZ5xLnFo7CI3LRzPj0du96RouM.apk`
- **Embedded API Config (`apps/mobile/lib/api.ts`):**
  - `resolveMobileApiConfig` enforces a valid non-localhost `https://` `EXPO_PUBLIC_API_URL` in non-dev builds and exposes `API_CONFIG_ERROR` if misconfigured.
  - `EXPO_PUBLIC_API_URL=https://pk-groceries-api-staging.onrender.com` was injected via the EAS `preview` environment.
- **Permissions & Security (`apps/mobile/app.json`):**
  - Package: `in.pkgroceries.customer`, scheme `pkgroceries`, portrait orientation, plugins `expo-router`, `expo-secure-store`, `expo-status-bar`.
  - Auth tokens stored in `expo-secure-store`; `fetchWithTimeout` enforces a `15,000 ms` `AbortController` timeout with user-friendly timeout/offline error messages.
- **Physical Device Status:** `0` Android devices connected (`adb devices -l`); physical-device testing checklist documented in `docs/OWNER_GO_LIVE_CHECKLIST.md`.

---

## 2. Secure First Admin Account Provisioning

- **Current Staging Status:** `0` admin accounts provisioned (no hardcoded/default admin credentials exist; public `/api/v1/auth/register` only creates `CUSTOMER` accounts).
- **Existing Bootstrap Gap Found & Fixed:**
  - `packages/database/src/admin-bootstrap.ts` (`bootstrapAdminUser`) already safely creates an `ADMIN` user from `ADMIN_EMAIL`, `ADMIN_PHONE` (E.164), and `ADMIN_PASSWORD` (min 12 chars) without overwriting existing `passwordHash` values.
  - However, `packages/database/prisma/seed.ts` unconditionally inserts 12 demo categories and 52 demo products after calling `bootstrapAdminUser`.
  - **Operational Improvement Added:** Created standalone `packages/database/src/bootstrap-admin.ts` and `"admin:bootstrap": "tsx src/bootstrap-admin.ts"` in `packages/database/package.json` so the owner can bootstrap the first admin account on `pk-groceries-staging` with **zero** demo data inserted.

---

## 3. Real Product Catalogue Preparation

- **Importer Inspection & Bug Fix:**
  - Inspected `apps/admin/lib/csv-import.ts` (`parseProductImportCsv`, `PRODUCT_CSV_TEMPLATE`) and `apps/api/src/admin.controller.ts` (`importProducts`).
  - **Defect Fixed:** `apps/admin/lib/csv-import.ts` included optional `description` in parsed rows, but `importProductRowSchema` (`.strict()`) in `apps/api/src/admin.controller.ts` omitted `description`, which would have caused `400 Bad Request` when importing CSVs with descriptions. Added `description` to `importProductRowSchema` and `tx.product.create` in `apps/api/src/admin.controller.ts`.
- **Template Created:** [product-catalogue-template.csv](file:///Users/nitinmaurya/PK-Groceries/docs/templates/product-catalogue-template.csv) (clean header-only template matching `PRODUCT_CSV_TEMPLATE`; `0` fake products/categories/prices/stock inserted).

---

## 4. Inventory & Order Workflow Verification (Code-Level)

Verified directly in `apps/api/src`:

- **Product availability & stock validation (`cart.controller.ts`):** Rejects inactive products, `isDemo=true` products, inactive variants, out-of-stock items (`availableStock < 1`), and quantities exceeding `availableStock` (`quantity > availableStock`).
- **Checkout validation (`orders.controller.ts`):** Enforces `idempotency-key`, server-side cart stock re-check, `PAY_AT_STORE` pickup check (`settings?.pickupEnabled`), delivery/pincode check (`deliveryEnabled && serviceablePincodes.length > 0`, blocking `COD`/`UPI_MANUAL`/`RAZORPAY` with `503` while delivery is disabled), and `UPI_QR_IMAGE_URL` / `RAZORPAY_KEY_ID`+`RAZORPAY_KEY_SECRET` checks.
- **Admin order status, inventory adjustments, cancellation & refunds (`admin-orders.controller.ts`, `inventory.controller.ts`):** State-machine transitions enforced; `DELIVERED` requires `paymentStatus === 'PAID'`; `CANCELLED` restores product/variant `stockQty` and logs `StockMovement`; `inventory.controller.ts` prevents reducing stock below zero (`stockQty >= -delta`) and logs `ADMIN:<actor>:<reason>` movements; Non-GST PDF invoices served via `buildOrderInvoicePdf`.
- **Live Staging Limitation:** Authenticated live order creation, admin status updates, and inventory adjustments on `pk-groceries-staging` cannot be executed until the owner provisions the first admin account and imports real products.

---

## 5. Security & Payment Safety Confirmation

- **Admin APIs & RBAC:** Unauthenticated `/api/v1/admin/orders` and `/api/v1/store/settings` return `HTTP 401 UNAUTHORIZED`; all admin controllers are guarded by `AuthGuard` + `RolesGuard` (`@Roles('ADMIN', 'STAFF')` or `@Roles('ADMIN')`).
- **Default Credentials & Secrets:** None exist in code, frontend bundles, or Git.
- **Live Checkout Flags (`GET /api/v1/store/checkout-config`):**
  - `razorpayEnabled: false` (Razorpay Live disabled)
  - `upiEnabled: false`, `upiQrImageUrl: null` (UPI disabled)
  - `deliveryEnabled: false`, `serviceablePincodes: []` (Delivery disabled)
  - `pickupEnabled: true`, `payAtStoreEnabled: true` (Pickup & Pay at Store enabled)
  - Non-GST invoice mode active by default (`assertGstInvoiceReady()` only used if `gst=true`).

---

## 6. Verification Results (Phase 7 Changes)

- `npm --prefix packages/database run typecheck`: **Passed**
- `npm --prefix packages/database test`: **4/4 passed** (`bootstrapAdminUser` unit tests)
- `npm --prefix apps/api run typecheck`: **Passed**
- `apps/api` build & test suite (`src/*.test.ts test/*.test.ts`): **26/26 passed** (`fail 0`, `skipped 0`, including full API integration test for registration, admin authorization, categories, stock, cart, pickup order, and cancellation)

---

## 7. Exact Owner Actions Remaining

1. **Bootstrap First Admin:** Run `ADMIN_EMAIL=... ADMIN_PHONE=... ADMIN_PASSWORD=... pnpm --filter @pk-groceries/database admin:bootstrap` against `pk-groceries-staging` (never run `db:seed`).
2. **Create Categories & Import Catalogue:** Add real categories in Admin `/products`, fill [product-catalogue-template.csv](file:///Users/nitinmaurya/PK-Groceries/docs/templates/product-catalogue-template.csv), and import via Admin `/products`.
3. **Verify Store & Payment Settings:** Confirm store profile in Admin `/settings`; keep Razorpay/UPI disabled until verified UPI QR is uploaded.
4. **Test Android APK on Physical Device:** Install `https://expo.dev/artifacts/eas/Z9RXvj0kyEP8vYrwoHZ5xLnFo7CI3LRzPj0du96RouM.apk` and complete the checklist in [OWNER_GO_LIVE_CHECKLIST.md](file:///Users/nitinmaurya/PK-Groceries/docs/OWNER_GO_LIVE_CHECKLIST.md).
5. **Optional Free Email/Push & PR Merge:** Sign in to Brevo / authorize Firebase Spark Free if desired, and merge PR #1 when ready for production.
