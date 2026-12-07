# PK Groceries — Phase 8 Real Store Onboarding & Pre-Launch Readiness Report

## 1. Current Database Snapshot (Read-Only Staging Inspection)

Read-only inspection of the staging PostgreSQL database (`pk-groceries_pg_staging_data`, preserved untouched):

- **Products**: `53` total (`52` `isDemo: true`, `1` `isDemo: false`, `1` with `stockQty > 0`)
- **Categories**: `13`
- **Variants**: `0`
- **Suppliers / Purchase Orders**: `0` suppliers, `0` purchase orders
- **Orders**: `2`
- **Users**: `3` active `ADMIN`, `0` `STAFF`, `1` active `CUSTOMER`
- **StoreSettings (`id=1`)**: `null` (not yet saved by the owner in Admin `/settings`)

---

## 2. Real Catalogue Readiness

- **COMPLETE (Code, Template & Validation) / BLOCKED — OWNER INPUT REQUIRED (Real Store Catalogue)**
- `docs/CATALOGUE_IMPORT_TEMPLATE.csv` and `apps/admin/lib/csv-import.ts` support `name`, `sku`, `categorySlug`, `brand`, `description`, `pricePaise`, `stockQty`, `unitLabel`, `imageUrl`, `isActive`, `lowStockAt`, and `isDemo`.
- Added unit test in `apps/admin/lib/csv-import.test.ts` verifying `isDemo=true` row rejection and `description` validation (`3/3` admin tests pass).
- No owner-supplied CSV file was present in the repository; no fake products were invented or imported into staging.

---

## 3. Store Profile Readiness

- **PARTIALLY COMPLETE (Code & Checklist Ready) / BLOCKED — OWNER INPUT REQUIRED**
- `GET /v1/admin/config-readiness` reports `storeProfile` as `configured: false` (`missingVariables: ["BUSINESS_LEGAL_NAME", "BUSINESS_ADDRESS"]`).
- Store hours, contact details, and cancellation/return policies await owner entry per `docs/OWNER_DATA_ENTRY_GUIDE.md`.

---

## 4. Delivery Configuration Readiness

- **COMPLETE (Admin UI & API) / BLOCKED — OWNER INPUT REQUIRED**
- `StoreSettings(id=1)` is `null` in staging; `deliverySettings` readiness is `configured: false` (`missingVariables: ["SERVICEABLE_PINCODES_AND_DELIVERY_ENABLED"]`).
- Delivery zones (6-digit pincodes), delivery charge, minimum order, free-delivery threshold, and pickup/delivery toggles must be saved by the owner in Admin `/settings`.

---

## 5. Admin Account Readiness

- **COMPLETE**
- `3` active `ADMIN` accounts exist in staging; existing `passwordHash` values and credentials were preserved untouched.
- Cookie-based admin login, session refresh, logout (`AdminSidebar`), RBAC (`CUSTOMER` blocked with `403`), and protected admin routes are verified by automated integration and Playwright E2E tests.
- E2E tests remain isolated on `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` and `pk_groceries_e2e`.

---

## 6. Payment and Notification Configuration Status

Non-secret evaluation via `evaluateIntegrationReadiness` (no credentials printed; no live transactions or real notifications executed):

| Integration        | Code Implemented | Configuration Present                                                                                    | External Provider Verified | Live Tx / Delivery Verified |
| ------------------ | ---------------- | -------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------------- |
| Razorpay           | Yes              | **BLOCKED — OWNER INPUT REQUIRED** (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) | No (unit mocked)           | No                          |
| Manual UPI         | Yes              | **BLOCKED — OWNER INPUT REQUIRED** (`UPI_QR_IMAGE_URL`)                                                  | N/A                        | No                          |
| Email (SMTP Relay) | Yes              | **BLOCKED — OWNER INPUT REQUIRED** (`SMTP_WEBHOOK_URL`, `SMTP_FROM`)                                     | No (unit mocked)           | No                          |
| Expo Push          | Yes              | **BLOCKED — OWNER INPUT REQUIRED** (`EXPO_ACCESS_TOKEN`)                                                 | No (unit mocked)           | No                          |
| WhatsApp           | Yes              | **BLOCKED — OWNER INPUT REQUIRED** (`WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`)                  | No (unit mocked)           | No                          |
| GST Invoices       | Yes              | **BLOCKED — OWNER INPUT REQUIRED** (`BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_GSTIN`)         | N/A                        | N/A                         |
| Storage            | Yes              | **COMPLETE** (`local` active; S3 SigV4 adapter ready)                                                    | Local verified (S3 mocked) | Local only                  |

---

## 7. Android HTTPS Staging Configuration

- **COMPLETE (Code Guard) / BLOCKED — OWNER INPUT REQUIRED (`EXPO_PUBLIC_API_URL`)**
- `mobileStagingApi` readiness reports `configured: false` (`invalidVariables: ["EXPO_PUBLIC_API_URL"]` — no owner-approved HTTPS staging URL configured yet).
- `resolveMobileApiConfig` in `apps/mobile/lib/api.ts` rejects missing, `localhost`, or non-`https://` URLs in non-dev builds.
- EAS project ID (`cccc1cdf-8017-430b-85bd-ad027a7d805e`), package (`in.pkgroceries.customer`), and keystore (`Build Credentials F0MFZxkktf`) are preserved; no new EAS build was triggered, and physical device testing remains pending.

---

## 8. Security Advisory Status

- **PARTIALLY COMPLETE** (Unchanged from Phase 6/7: `30` production advisories — `7` moderate, `23` high — in `pnpm-lock.yaml`).
- Direct `@nestjs/core@10.4.22` and `zod@3.25.76` require NestJS 11 / Zod 4 major migrations; remaining advisories sit inside `expo` SDK 53 / `metro` / `prisma` trees. Deferred to a dedicated major-upgrade cycle rather than forcing blind overrides.

---

## 9. Pre-Launch Workflow Verification

- **Customer & Admin Business Workflows**: **COMPLETE (Automated Integration & Isolated E2E)**
  - Verified in `@pk-groceries/api` (`23/23` tests) and Playwright E2E (`3/3` tests on `pk_groceries_e2e`): registration, login, invalid-login/customer-role rejection, product/variant/stock management, cart, address, delivery eligibility, coupon validation, checkout, order tracking, cancellation, refunds, supplier/purchase receiving, POS sale/receipt, dashboard metrics, and PDF invoice download + isolation.

---

## 10. Test and Build Results (`task-1827`)

- `pnpm format` & `pnpm format:check`: **COMPLETE** (Passed)
- `pnpm typecheck`: **COMPLETE** (Passed)
- `pnpm lint`: **COMPLETE** (Passed)
- `pnpm test`: **COMPLETE** (**40/40** passed: `@pk-groceries/shared` `5/5`, `@pk-groceries/database` `4/4`, `@pk-groceries/web` `2/2`, `@pk-groceries/mobile` `3/3`, `@pk-groceries/api` `23/23`, `@pk-groceries/admin` `3/3`)
- `pnpm build`: **COMPLETE** (**6/6** packages built)
- `pnpm test:e2e` (isolated `pk_groceries_e2e` on `5433`): **COMPLETE** (**3/3** passed in `27.1s`)
- `prisma validate` & `prisma migrate status` (E2E `5433` & Staging `5432`): **COMPLETE** (`11` migrations, both up to date)
- Staging Health (`http://localhost:4000/api/health/ready`): **COMPLETE** (`{"status":"ready","database":"connected"}`)

---

## 11. Exact Owner Actions Required

1. Enter real store products (Admin `/products` or `docs/CATALOGUE_IMPORT_TEMPLATE.csv`) to replace the `52` demo items.
2. Configure and save `StoreSettings` (delivery pincodes, delivery charge, minimum order, free-delivery threshold, pickup/delivery toggles) in Admin `/settings`.
3. Supply environment variables for store legal identity/GST, Razorpay (test mode first), Manual UPI (`UPI_QR_IMAGE_URL`), Email, Expo Push, WhatsApp, and optional S3 storage.
4. Supply an HTTPS staging `EXPO_PUBLIC_API_URL` in `apps/mobile/eas.json` / EAS Env, then build the next preview APK and test on a physical Android device.
5. **Production deployment has not been performed.**

---

## 12. Remaining Technical Blockers

1. **Missing Owner Business Data & StoreSettings**: `52/53` demo products; `StoreSettings(id=1)` unconfigured.
2. **Missing External Provider Credentials & Statutory GST Details**: Razorpay, UPI QR, Email, Expo Push, WhatsApp, GSTIN, S3.
3. **Missing Mobile HTTPS Staging URL & Physical Android QA**: Postponed until `EXPO_PUBLIC_API_URL` is supplied.
4. **Deferred Major Dependency Upgrades**: `30` prod advisories requiring NestJS 11, Zod 4, Expo SDK 54+, and Prisma CLI major upgrades.
