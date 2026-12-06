# PK Groceries — Phase 5 Business Readiness, Security & End-to-End QA Report

## 1. Previous Phase Completion Status

- **Phase 1 (Razorpay raw-body webhook, admin bootstrap, web thumbnails & search)**: **COMPLETE** (Code & Automated Tests)
- **Phase 2 (Mobile timeout/offline, variants, cancel/refund, EAS preview APK `d95c5a6f-badc-447a-a65e-d1cf5f0dfc67`)**: **COMPLETE** (Code, Export & Static APK Check) / **BLOCKED — OWNER INPUT REQUIRED** (Physical Device QA & `EXPO_PUBLIC_API_URL`)
- **Phase 3 (Admin sidebar/logout, session refresh, dashboard metrics, catalog/order/inventory/POS workflows, mobile API URL guard)**: **COMPLETE** (Code & Automated Tests)
- **Phase 4 (Razorpay test-mode, UPI reference, Email/Push/WhatsApp adapters, PDF invoices, GST validation, S3 SigV4 storage)**: **COMPLETE** (Code & Mocked/Unit Tests) / **BLOCKED — OWNER INPUT REQUIRED** (External Provider Credentials)

---

## 2. Current Catalogue & Business-Data Readiness

- **Read-only Database Snapshot (Staging PostgreSQL `pg_staging_data` preserved)**:
  - Total products: `53` (`52` marked `isDemo: true`, `1` non-demo)
  - Products with `stockQty > 0`: `1`
  - Categories: `13` · Users: `4` · Orders: `2` · Suppliers: `0` · Purchase Orders: `0` · Coupons: `1`
- **Catalogue Import & Owner Guide**: **COMPLETE (Code, Template & Guide)** / **BLOCKED — OWNER INPUT REQUIRED (Real Store Data)**
  - `docs/CATALOGUE_IMPORT_TEMPLATE.csv` and `apps/admin/lib/csv-import.ts` validate headers, required fields, integer paise prices, duplicate SKUs, and active `categorySlug`s with preview & confirmation before persisting.
  - Expanded `docs/OWNER_DATA_ENTRY_GUIDE.md` covering store profile, contact info, catalogue/CSV import, variants, images, pricing/stock, delivery zones/fees/free-delivery thresholds, business hours, return/cancellation policies, GST configuration, and payment/notification credentials.
  - Demo records were **not** modified, deleted, or activated, and no business data was invented.

---

## 3. Admin Workflow Findings

- **Suppliers, Purchase Orders, Receiving & Returns (`apps/admin/app/purchases/page.tsx`, `purchases.controller.ts`)**: **COMPLETE** (Code & API Integration Tests)
- **CRM, Loyalty & Support Tickets (`apps/admin/app/crm/page.tsx`, `crm.controller.ts`)**: **COMPLETE** (Code & API Integration Tests)
- **Coupons (`apps/admin/app/coupons/page.tsx`, `coupons.controller.ts`)**: **COMPLETE** (Code & API Integration Tests)
- **Delivery Settings (`apps/admin/app/settings/page.tsx`, `store.controller.ts`)**: **COMPLETE** (Code & API Integration Tests)
- **POS & Receipts (`apps/admin/app/pos/page.tsx`, `pos.controller.ts`)**: **COMPLETE** (Code & API Integration Tests)
- **Admin RBAC & Staff Management (`apps/admin/app/staff/page.tsx`, `admin.controller.ts`)**: **COMPLETE** (Code & API Integration Tests)

---

## 4. Payment & Refund Consistency Results

- **UPI Availability Decoupling (`apps/api/src/store.controller.ts`, `apps/api/src/payments.controller.ts`)**: **COMPLETE**
  - Fixed accidental coupling where `upiEnabled` / `manualUpi` required `deliveryEnabled: true`. UPI availability now depends strictly on `UPI_QR_IMAGE_URL` configuration, while unverified customer-submitted references (`POST /v1/payments/upi/reference`) stay `PENDING` until staff verification.
- **Partial & Full Webhook Refunds (`apps/api/src/payments.controller.ts`, `apps/api/src/payments.test.ts`)**: **COMPLETE**
  - Updated `razorpayWebhook` (`refund.processed`) to aggregate all `refunded` `PaymentTransaction`s for the order before transitioning `paymentStatus` to `'REFUNDED'`, so multiple partial refunds are tracked accurately without premature full-refund status.
- **No live payments or refunds were initiated.**

---

## 5. Invoice & Storage Verification

- **PDF Invoices (`apps/api/src/pdf-invoice.ts`, `apps/api/src/pdf-invoice.test.ts`)**: **COMPLETE**
  - Upgraded `buildOrderInvoicePdf` to wrap long product/variant names, escape PDF special characters (`(`, `)`, `\`), and paginate multi-page invoices (`LINES_PER_PAGE = 48` with dynamic `/Pages /Kids` and `/Count`).
  - Verified customer isolation (`GET /v1/orders/:id/invoice.pdf` returns `404` for other users' orders), admin access (`GET /v1/admin/orders/:id/invoice.pdf` returns `200 application/pdf` `%PDF-1.4`), and `?gst=true` rejection (`409 Conflict`) when statutory GST details are missing.
- **Storage (`apps/api/src/storage.service.ts`, `apps/api/src/storage.test.ts`)**: **COMPLETE (Local Active + Mocked S3 SigV4)** / **BLOCKED — OWNER INPUT REQUIRED (Real S3 Bucket)**
  - Local disk storage is active and verified; S3-compatible SigV4 signing (`PUT`, `GET`, `DELETE`), public/private key separation, and error handling are verified via mocked `fetch` tests (not against a live cloud bucket).

---

## 6. Dependency & Security Findings

- **Application Security**: **COMPLETE** — RBAC (`AuthGuard`, `RolesGuard`), raw-body Razorpay webhook HMAC verification, idempotency keys, serializable stock transactions, customer data isolation on orders/invoices/push tokens, and non-dev mobile API URL validation are all active and verified.
- **Dependency Advisories (`pnpm audit --prod`)**: **PARTIALLY COMPLETE** (Documented; no risky major-version overrides forced)
  - `30` production-tree advisories (`7` moderate, `23` high) / `32` total (`8` moderate, `24` high) remain in `pnpm-lock.yaml`, concentrated in:
    - Direct packages already at latest compatible minor/patch on current major: `@nestjs/core@10.4.22` (moderate — fix requires NestJS 11 major), `zod@3.25.76` (high — fix requires Zod 4 major).
    - Transitive Expo / CLI packages: `glob`, `minimatch`, `tar`, `uuid`, `deepmerge-ts`, `image-size` inside `expo` / `@expo/cli` / `@nestjs/cli` (fix requires Expo SDK upgrade).
  - Remediation: Schedule planned major-version upgrades for NestJS 11, Zod 4, and Expo SDK in a dedicated maintenance cycle with full regression testing.

---

## 7. Customer-to-Admin E2E Results

- **API + PostgreSQL Integration Suite (`apps/api/test/api.integration.test.ts`)**: **COMPLETE** (`22/22` tests in `@pk-groceries/api` passed)
  - Covers customer registration/login, admin RBAC enforcement, category & product creation, variants, stock adjustments, cart, coupon validation, pickup order & cancellation, supplier/purchase receiving, POS sale & receipt, CRM/support tickets, CSV import, and PDF invoice download + isolation + GST guard.
- **Playwright Browser E2E (`pnpm test:e2e`)**: **PARTIALLY COMPLETE** (`1/3` passed, `2/3` blocked)
  - Passed: `rejects invalid admin login and blocks customer role from admin portal`.
  - Blocked: `variants, mobile viewport, order history, and logout flow` and `admin and customer can manage stock, buy verified goods, track order, and record POS sale` failed pre-test assertions because `ADMIN_EMAIL` and `ADMIN_PASSWORD` are not set in `.env`.

---

## 8. Mobile API Verification

- **Code & Contract Verification**: **COMPLETE** — `apps/mobile/lib/api.ts` enforces `REQUEST_TIMEOUT_MS = 15_000`, `SecureStore` token/refresh handling, and `API_CONFIG_ERROR` blocking silent `localhost` fallback in non-dev builds; cart, checkout, and order detail screens match backend variant and cancel/refund contracts.
- **Physical Device Testing**: **BLOCKED — OWNER INPUT REQUIRED** (postponed until owner supplies HTTPS staging `EXPO_PUBLIC_API_URL` and tests on a physical Android device).

---

## 9. Android Configuration Readiness

- **COMPLETE (Code Guard) / BLOCKED — OWNER INPUT REQUIRED (Staging HTTPS URL)**
- EAS project ID (`cccc1cdf-8017-430b-85bd-ad027a7d805e`), package (`in.pkgroceries.customer`), and signing credentials (`Build Credentials F0MFZxkktf`) are preserved.
- No new EAS APK build was triggered.

---

## 10. Performance & Database Findings

- **Prisma Validation & Migrations**: `prisma validate` passed; `prisma migrate status` confirmed all `11` migrations are applied and database schema is up to date.
- **Staging API Health**: `GET http://localhost:4000/api/health/ready` returned `{"status":"ready","database":"connected"}`.
- **Concurrency & Integrity**: Serializable transactions and atomic `updateMany` stock guards prevent overselling, negative stock, duplicate orders (`idempotencyScope` + `idempotencyKey`), and duplicate payment webhooks.

---

## 11. All Tests & Build Results

- `pnpm format` & `pnpm format:check`: **COMPLETE** (Passed)
- `pnpm typecheck`: **COMPLETE** (Passed across all packages)
- `pnpm lint`: **COMPLETE** (Passed across all packages)
- `pnpm test`: **COMPLETE** (**37/37** passed: `@pk-groceries/shared` `5/5`, `@pk-groceries/database` `4/4`, `@pk-groceries/web` `2/2`, `@pk-groceries/admin` `2/2`, `@pk-groceries/mobile` `2/2`, `@pk-groceries/api` `22/22`)
- `pnpm build`: **COMPLETE** (**6/6** packages built)
- `pnpm --filter @pk-groceries/database exec prisma validate` & `prisma migrate status`: **COMPLETE** (Passed, 11 migrations)
- `pnpm test:e2e`: **PARTIALLY COMPLETE** (`1/3` passed; `2/3` require `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`)

---

## 12. Files Changed (Phase 5)

- `apps/api/src/store.controller.ts`
- `apps/api/src/payments.controller.ts`
- `apps/api/src/payments.test.ts`
- `apps/api/src/pdf-invoice.ts`
- `apps/api/src/pdf-invoice.test.ts`
- `apps/api/test/api.integration.test.ts`
- `docs/OWNER_DATA_ENTRY_GUIDE.md`
- `docs/PHASE_5_BUSINESS_READINESS_SECURITY_QA_REPORT.md` (this report)

---

## 13. Remaining Defects & Blockers

1. **External Credentials & Statutory Details**: **BLOCKED — OWNER INPUT REQUIRED** (Razorpay keys, UPI QR URL, SMTP relay, Expo Push token, WhatsApp Cloud credentials, GSTIN/legal entity, S3 credentials if used).
2. **Demo Catalogue State**: **BLOCKED — OWNER INPUT REQUIRED** (52/53 products are demo, only 1 product has stock > 0).
3. **Mobile Preview Staging URL & Physical Device QA**: **BLOCKED — OWNER INPUT REQUIRED** (`EXPO_PUBLIC_API_URL` HTTPS URL + physical Android test).
4. **Playwright Full-Journey E2E**: **PARTIALLY COMPLETE** (`ADMIN_EMAIL` and `ADMIN_PASSWORD` needed in `.env` for authenticated admin E2E specs).
5. **Lockfile Advisories**: **PARTIALLY COMPLETE** (`30` prod advisories requiring planned major upgrades of NestJS 11 / Zod 4 / Expo SDK).

---

## 14. Exact Owner Actions & Missing Credentials

1. Enter real store products (via `/products` or `docs/CATALOGUE_IMPORT_TEMPLATE.csv`), delivery pincodes/fees (`/settings`), and store hours/policies (`docs/OWNER_DATA_ENTRY_GUIDE.md`).
2. Supply environment credentials for Razorpay, Manual UPI (`UPI_QR_IMAGE_URL`), Email/Push/WhatsApp, GST (`BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_GSTIN`), and optional S3 storage.
3. Supply HTTPS staging `EXPO_PUBLIC_API_URL` in `apps/mobile/eas.json` / EAS Env, then trigger a new preview APK and run physical Android QA.
4. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` locally to run the remaining 2 Playwright E2E specs (`pnpm test:e2e`).
5. **Production deployment has not been performed.**
