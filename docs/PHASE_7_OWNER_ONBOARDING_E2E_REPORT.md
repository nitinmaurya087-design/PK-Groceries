# PK Groceries — Phase 7 Owner Onboarding, Real Business Data Readiness & Complete E2E Report

## 1. Previous Phase Status

- **Phases 1–6**: Preserved intact (`39/39` unit/integration tests, `6/6` builds, `11` Prisma migrations, `pk-groceries_pg_staging_data` preserved).
- **Phase 6 Blockers Addressed in Phase 7**:
  - Created an isolated disposable PostgreSQL container (`pk-groceries-e2e-postgres`, port `5433`, volume `pk-groceries_pg_e2e_data`) and executed all `3/3` Playwright E2E specs (`28.4s`).
  - Expanded `CATALOGUE_IMPORT_TEMPLATE.csv` & `apps/admin/lib/csv-import.ts` (`description`, `isDemo` guard).
  - Expanded `GET /v1/admin/config-readiness` to `11` checks (adding `storeProfile`, `catalogue`, `deliverySettings`, `mobileStagingApi`) and rendered the live Owner Setup & Configuration Checklist in Admin `/settings`.

---

## 2. E2E Database Isolation Design

- **Container**: `pk-groceries-e2e-postgres` (`postgres:16-alpine`), mapped to `127.0.0.1:5433` with dedicated volume `pk-groceries_pg_e2e_data` and database `pk_groceries_e2e`.
- **Server Isolation (`playwright.config.ts`)**: When `E2E_DATABASE_URL` is set, Playwright spawns isolated API (`4010`), Web (`3010`), and Admin (`3011`) servers with `API_URL`, `NEXT_PUBLIC_API_URL`, `CORS_ORIGINS`, and `DATABASE_URL` pointing strictly to `pk_groceries_e2e`.
- **Admin Isolation**: Bootstrapped a disposable E2E-only admin (`E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`) in `pk_groceries_e2e`; owner credentials and staging DB were untouched.
- **Cleanup**: Each Playwright spec deletes only records created by its `runId` and restores `StoreSettings(id=1)` in `pk_groceries_e2e`.

---

## 3. Playwright Test-by-Test Results

Executed via `pnpm test:e2e` against `pk_groceries_e2e` (`task-1803`):

1. `e2e/critical-flows.spec.ts` — `rejects invalid admin login and blocks customer role from admin portal`: **COMPLETE** (Passed in `1.7s`).
2. `e2e/critical-flows.spec.ts` — `variants, mobile viewport, order history, and logout flow`: **COMPLETE** (Passed in `10.5s`).
3. `e2e/grocery-journey.spec.ts` — `admin and customer can manage stock, buy verified goods, track order, and record POS sale`: **COMPLETE** (Passed in `20.4s`).

- **Total**: **3/3 passed (`28.4s`)**.

---

## 4. Staging Database Preservation Verification

- `pk-groceries_pg_staging_data` and `pk-groceries-postgres-1` / `pk-groceries-api-1` (`4000`) remained untouched.
- Staging health check (`GET http://localhost:4000/api/health/ready`): `{"status":"ready","database":"connected"}`.
- Read-only staging DB counts verified after all E2E & test runs:
  - `products: 53`, `demoProducts: 52`, `inStockProducts: 1`, `categories: 13`, `users: 4`, `orders: 2` (exact match to pre-Phase-7 baseline).

---

## 5. Owner Onboarding Readiness

- **COMPLETE (Code, Checklist UI & Guide) / BLOCKED — OWNER INPUT REQUIRED (Real Business Data)**
  - `apps/admin/app/settings/page.tsx` now displays the live **Owner setup & integration readiness checklist** backed by `GET /v1/admin/config-readiness`.
  - `docs/OWNER_DATA_ENTRY_GUIDE.md` documents store profile, contact info, catalogue/CSV import, variants, images, pricing/stock, delivery areas/fees/free-delivery thresholds, store hours, return/cancellation policies, GST details, and payment/notification env vars.

---

## 6. Catalogue Import Readiness

- **COMPLETE** — Updated `docs/CATALOGUE_IMPORT_TEMPLATE.csv` and `apps/admin/lib/csv-import.ts` (`PRODUCT_CSV_TEMPLATE`):
  - Columns: `name,sku,categorySlug,brand,description,pricePaise,stockQty,unitLabel,imageUrl,isActive,lowStockAt,isDemo`.
  - Validates required fields, duplicate SKUs (in-CSV and existing catalog), integer paise prices, integer stock, active `categorySlug`, valid `http(s)` `imageUrl`, `description` length (`<=1000`), and blocks `isDemo=true` rows from being imported as real store stock.
  - Preserves preview, row-level errors, and explicit import confirmation in `apps/admin/app/products/page.tsx`.

---

## 7. Admin Account Readiness

- **COMPLETE** — `bootstrapAdminUser` (`packages/database/src/admin-bootstrap.ts`) creates the first admin only when `ADMIN_EMAIL`, `ADMIN_PHONE`, and `ADMIN_PASSWORD` are supplied, preserves existing `passwordHash` values, never overwrites owner passwords, and enforces RBAC (`CUSTOMER` blocked from admin routes).

---

## 8. Configuration Checker Results

`GET /v1/admin/config-readiness` (`apps/api/src/config-readiness.ts`) now evaluates all `11` operational areas without exposing secrets:

- `storeProfile`, `catalogue`, `deliverySettings`, `mobileStagingApi`, `razorpay`, `manualUpi`, `email`, `expoPush`, `whatsapp`, `gstInvoice`, `storage`.
- Each item reports `codeImplemented`, `configured`, `missingVariables`, `invalidVariables`, `providerConnectivityVerified`, and `liveDeliveryOrTransactionVerified`.

---

## 9. Android Staging Preparation

- **COMPLETE (Code Guard) / BLOCKED — OWNER INPUT REQUIRED (`EXPO_PUBLIC_API_URL`)**
  - `resolveMobileApiConfig` in `apps/mobile/lib/api.ts` (tested in `apps/mobile/lib/api-config.test.ts`) enforces `https://` and blocks `localhost` in non-dev builds.
  - EAS project ID (`cccc1cdf-8017-430b-85bd-ad027a7d805e`), package (`in.pkgroceries.customer`), and keystore (`Build Credentials F0MFZxkktf`) are preserved; no new EAS build was triggered.

---

## 10. Security Remediation Matrix (30 Prod Advisories)

| Package              | Severity            | Scope                              | Patched                 | Compatibility & Recommended Action    | Owner / Major Required |
| -------------------- | ------------------- | ---------------------------------- | ----------------------- | ------------------------------------- | ---------------------- |
| `@nestjs/core`       | Moderate (1)        | Direct (`apps/api`)                | `>=11.1.18`             | Requires NestJS 10 → 11 migration     | Yes (Major)            |
| `zod`                | High (1)            | Direct (`shared`, `api`, `mobile`) | `>=4.6.6`               | Requires Zod 3 → 4 contract migration | Yes (Major)            |
| `deepmerge-ts`       | High (1)            | Transitive (`prisma`)              | `>=8.0.0`               | Requires Prisma CLI major upgrade     | Yes (Major)            |
| `tar`                | High (19) / Mod (1) | Transitive (`expo`/`@expo/cli`)    | `>=8.0.0` / `>=8.0.2`   | Locked inside Expo SDK 53 CLI         | Yes (Expo SDK 54+)     |
| `image-size`         | High (2)            | Transitive (`metro`)               | `>=2.0.3`               | Locked inside RN 0.79.5 Metro         | Yes (Expo SDK 54+)     |
| `glob` / `minimatch` | Moderate (4)        | Transitive (`@expo/cli`)           | `>=13.0.7` / `>=11.0.8` | Locked inside Expo SDK 53 CLI         | Yes (Expo SDK 54+)     |
| `uuid`               | Moderate (1)        | Transitive (`@expo/cli>xcode`)     | `>=11.1.1`              | Locked inside Expo SDK 53 CLI         | Yes (Expo SDK 54+)     |

---

## 11. All Verification Results (`task-1803`)

- `pnpm format` & `pnpm format:check`: **COMPLETE** (Passed)
- `pnpm typecheck`: **COMPLETE** (Passed)
- `pnpm lint`: **COMPLETE** (Passed)
- `pnpm test`: **COMPLETE** (**39/39** passed across all 6 packages)
- `pnpm build`: **COMPLETE** (**6/6** packages built)
- `pnpm test:e2e` (isolated `pk_groceries_e2e` on `5433`): **COMPLETE** (**3/3** passed in `28.4s`)
- `prisma validate` & `prisma migrate status` (E2E `5433` & Staging `5432`): **COMPLETE** (`11` migrations, both up to date)
- Staging API Health (`http://localhost:4000/api/health/ready`): **COMPLETE** (`{"status":"ready","database":"connected"}`)

---

## 12. Files Changed (Phase 7)

- `playwright.config.ts`
- `e2e/critical-flows.spec.ts`
- `e2e/grocery-journey.spec.ts`
- `docs/CATALOGUE_IMPORT_TEMPLATE.csv`
- `apps/admin/lib/csv-import.ts`
- `apps/api/src/config-readiness.ts`
- `apps/api/src/admin.controller.ts`
- `apps/api/test/api.integration.test.ts`
- `apps/admin/app/settings/page.tsx`
- `docs/PHASE_7_OWNER_ONBOARDING_E2E_REPORT.md` (this report)

---

## 13. Remaining Owner Actions

1. Replace the `52` demo products with real store inventory (via Admin `/products` or `docs/CATALOGUE_IMPORT_TEMPLATE.csv`) and configure delivery pincodes/charges in `/settings`.
2. Supply production/staging environment variables for Razorpay, Manual UPI (`UPI_QR_IMAGE_URL`), Email, Expo Push, WhatsApp, GSTIN/legal entity, and optional S3 storage.
3. Supply HTTPS staging `EXPO_PUBLIC_API_URL` in `apps/mobile/eas.json` / EAS Env, then trigger a new preview APK and verify on a physical Android device.
4. Schedule major-version upgrades (NestJS 11, Zod 4, Expo SDK 54+, Prisma CLI) to clear the `30` deferred lockfile advisories.
5. **Production deployment has not been performed.**
