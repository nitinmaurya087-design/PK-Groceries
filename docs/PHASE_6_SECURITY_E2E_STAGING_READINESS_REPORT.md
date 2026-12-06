# PK Groceries — Phase 6 Security, E2E & Staging Readiness Report

## 1. Phase 5 Blockers Reviewed

- **Blocked Playwright E2E Tests (`2/3`)**: Updated `e2e/critical-flows.spec.ts` and `e2e/grocery-journey.spec.ts` to prefer dedicated `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` (keeping owner credentials separate). An isolated disposable E2E database is not configured in this environment, so `pg_staging_data` was preserved untouched.
- **Production Dependency Advisories (`30`)**: Audited all `30` production advisories (`7` moderate, `23` high). All remaining advisories require major-version upgrades or Expo SDK 54+/CLI upgrades; deferred with a documented migration plan rather than forcing breaking overrides.
- **Android HTTPS Staging API Configuration**: Strengthened `apps/mobile/lib/api.ts` (`resolveMobileApiConfig`) to enforce `https://` in non-dev builds and added unit tests in `apps/mobile/lib/api-config.test.ts`.
- **External Integration Readiness**: Implemented a non-secret configuration readiness evaluator (`apps/api/src/config-readiness.ts`, `GET /v1/admin/config-readiness`, and `apps/api/src/config-readiness.test.ts`).

---

## 2. E2E Test-by-Test Status

Executed via `pnpm test:e2e` (Playwright Chromium):

1. `e2e/critical-flows.spec.ts` — `rejects invalid admin login and blocks customer role from admin portal`: **COMPLETE** (Passed in `2.2s`).
2. `e2e/critical-flows.spec.ts` — `variants, mobile viewport, order history, and logout flow`: **BLOCKED — OWNER INPUT REQUIRED** (Failed pre-test assertion: `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` and an isolated disposable E2E database are not configured; staging DB `pg_staging_data` was preserved untouched).
3. `e2e/grocery-journey.spec.ts` — `admin and customer can manage stock, buy verified goods, track order, and record POS sale`: **BLOCKED — OWNER INPUT REQUIRED** (Failed pre-test assertion: `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` and an isolated disposable E2E database are not configured; `pg_staging_data` was preserved untouched).

---

## 3. Dependency Advisories Before and After Remediation

- **Before (`pnpm audit --prod`)**: `30` advisories (`7` moderate, `23` high).
- **After (`pnpm audit --prod`)**: `30` advisories (`7` moderate, `23` high).
- **Breakdown by Package**:
  - `@nestjs/core@10.4.22` (`1` moderate — patched `>=11.1.18`)
  - `zod@3.25.76` (`1` high — patched `>=4.6.6`)
  - `deepmerge-ts` under `prisma` (`1` high — patched `>=8.0.0`)
  - `tar` under `expo>@expo/cli` (`20` advisories: `19` high, `1` moderate — patched `>=8.0.0` / `>=8.0.2`)
  - `image-size` under `metro` (`2` high — patched `>=2.0.3`)
  - `glob` under `@expo/cli` (`2` moderate — patched `>=13.0.7` / `>=14.0.6`)
  - `minimatch` under `@expo/cli>glob` (`2` moderate — patched `>=11.0.1` / `>=11.0.8`)
  - `uuid` under `@expo/cli>xcode` (`1` moderate — patched `>=11.1.1`)

---

## 4. Safe Upgrades Completed

- **None applied** (`0` lockfile mutations): `@nestjs/core@10.4.22` and `zod@3.25.76` are already on the latest compatible `10.x` / `3.x` releases, and all remaining advisories sit inside major-locked `expo` SDK 53 / `metro` / `prisma` trees. No `--force` or blind `pnpm.overrides` were used.

---

## 5. Major Upgrades Deferred and Reasons

1. **NestJS 10 → 11 (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/throttler`)**: Deferred to a dedicated backend migration PR; requires verifying NestJS 11 DI/Express/Throttler breaking changes across `apps/api`.
2. **Zod 3 → 4 (`packages/shared`, `apps/api`, `apps/mobile`)**: Deferred; Zod 4 changes error formatting and schema APIs across shared validation contracts.
3. **Expo SDK 53 → 54+ & Prisma Major CLI**: Deferred; upgrading `expo` / `@expo/cli` / `metro` (`tar`, `glob`, `minimatch`, `image-size`, `uuid`) requires upgrading React Native (`0.79.5`) and re-running EAS native Android builds.

---

## 6. Android Staging Configuration Status

- **Code & Validation**: **COMPLETE** — `resolveMobileApiConfig` in `apps/mobile/lib/api.ts` (tested in `apps/mobile/lib/api-config.test.ts`) allows `http://localhost:4000` in dev (`__DEV__ === true`) and rejects missing, `localhost`, or non-`https://` URLs in non-dev builds.
- **EAS Configuration & Physical Device QA**: **BLOCKED — OWNER INPUT REQUIRED** — No HTTPS staging `EXPO_PUBLIC_API_URL` has been supplied yet. EAS project ID (`cccc1cdf-8017-430b-85bd-ad027a7d805e`), package (`in.pkgroceries.customer`), and keystore (`Build Credentials F0MFZxkktf`) were preserved; no new EAS build was triggered.

---

## 7. External Integration Configuration Readiness

Implemented non-secret evaluator in `apps/api/src/config-readiness.ts` exposed at `GET /v1/admin/config-readiness` (Admin/Staff only):

| Integration              | Code Implemented | Config Validated                                                                    | External Connectivity Verified | Live Delivery / Tx Verified |
| ------------------------ | ---------------- | ----------------------------------------------------------------------------------- | ------------------------------ | --------------------------- |
| Razorpay                 | Yes              | Checker ready (keys pending)                                                        | No                             | No                          |
| Manual UPI               | Yes              | Checker ready (`UPI_QR_IMAGE_URL` pending)                                          | No                             | No                          |
| Email (SMTP Relay)       | Yes              | Checker ready (`SMTP_WEBHOOK_URL`, `SMTP_FROM` pending)                             | No                             | No                          |
| Expo Push                | Yes              | Checker ready (`EXPO_ACCESS_TOKEN` pending)                                         | No                             | No                          |
| WhatsApp Cloud API       | Yes              | Checker ready (`WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` pending)          | No                             | No                          |
| GST Invoices             | Yes              | Checker ready (`BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_GSTIN` pending) | N/A                            | N/A                         |
| Storage (`local` / `s3`) | Yes              | Local active; S3 SigV4 checker ready                                                | Local only (S3 mocked)         | Local only                  |

---

## 8. Owner Onboarding Guide Status

- **COMPLETE** — `docs/OWNER_DATA_ENTRY_GUIDE.md` and `docs/CATALOGUE_IMPORT_TEMPLATE.csv` cover store profile, catalogue CSV import, variants, images, pricing/stock, delivery zones/charges/free-delivery thresholds, business hours, cancellation/return rules, GST configuration, and payment/notification env vars without fabricating business data.

---

## 9. Final Security Regression Results

- **Admin Auth & RBAC**: **COMPLETE** (`23/23` `@pk-groceries/api` tests pass, including customer `403` on `/v1/admin/config-readiness` and admin endpoints).
- **Customer Isolation**: **COMPLETE** (Customer `404` on other users' `/v1/orders/:id/invoice.pdf`; `userId` scoping on orders, cart, addresses, push tokens).
- **Webhook & Payment Security**: **COMPLETE** (Raw-body HMAC verification, `401` on invalid/missing signatures, duplicate event idempotency, partial/full refund aggregation).
- **Secret Handling**: **COMPLETE** (`config-readiness.test.ts` verifies zero secret leakage in readiness output; `.env` not exposed).

---

## 10. Format, Typecheck, Lint, Tests, Builds, E2E and Prisma Results

Executed in final verification run (`task-1703`):

- `pnpm format` & `pnpm format:check`: **COMPLETE** (Passed)
- `pnpm typecheck`: **COMPLETE** (Passed)
- `pnpm lint`: **COMPLETE** (Passed)
- `pnpm test`: **COMPLETE** (**39/39** passed: `@pk-groceries/shared` `5/5`, `@pk-groceries/database` `4/4`, `@pk-groceries/admin` `2/2`, `@pk-groceries/web` `2/2`, `@pk-groceries/mobile` `3/3`, `@pk-groceries/api` `23/23`)
- `pnpm build`: **COMPLETE** (**6/6** packages built)
- `prisma validate` & `prisma migrate status`: **COMPLETE** (`11` migrations, `Database schema is up to date!`)
- Staging API Health (`http://localhost:4000/api/health/ready`): **COMPLETE** (`{"status":"ready","database":"connected"}`)
- `pnpm test:e2e`: **PARTIALLY COMPLETE** (`1/3` passed, `2/3` blocked on `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` + isolated E2E DB)
- `pnpm audit --prod`: `30 vulnerabilities found` (`7 moderate | 23 high`, deferred major upgrades)

---

## 11. Files Changed (Phase 6)

- `e2e/critical-flows.spec.ts`
- `e2e/grocery-journey.spec.ts`
- `apps/mobile/lib/api.ts`
- `apps/mobile/lib/api-config.test.ts` (new)
- `apps/api/src/config-readiness.ts` (new)
- `apps/api/src/config-readiness.test.ts` (new)
- `apps/api/src/admin.controller.ts`
- `apps/api/test/api.integration.test.ts`
- `docs/PHASE_6_SECURITY_E2E_STAGING_READINESS_REPORT.md` (this report)

---

## 12. Exact Remaining Owner Actions

1. Provision an isolated disposable E2E database + `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` to run the remaining `2/3` Playwright E2E specs without touching `pg_staging_data`.
2. Supply `EXPO_PUBLIC_API_URL` (HTTPS staging URL) in `apps/mobile/eas.json` / EAS Env, then build a new preview APK and run physical Android QA.
3. Enter real store products, delivery settings, and store policies (`docs/OWNER_DATA_ENTRY_GUIDE.md`), and supply external provider credentials (Razorpay, UPI QR, Email, Expo Push, WhatsApp, GSTIN, optional S3).
4. Schedule a separate major-upgrade maintenance cycle for NestJS 11, Zod 4, and Expo SDK 54+ to resolve the remaining `30` lockfile advisories.
5. **Production deployment has not been performed.**
