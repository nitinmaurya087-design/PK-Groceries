# PK Groceries — Final Go-Live Readiness Report

Date: 2026-12-06  
Repository: `/Users/nitinmaurya/PK-Groceries`  
Owner Input Checklist: `docs/FINAL_OWNER_INPUT_CHECKLIST.md`

---

## 1. Executive Summary

All safely executable technical migrations, database initializations, security upgrades, builds, and end-to-end verifications have been completed on the PK Groceries staging release candidate. External hosting, third-party provider credentials, real business/GST details, and physical Android device testing are cleanly isolated and documented in `docs/FINAL_OWNER_INPUT_CHECKLIST.md` with **no** invented values, **no** secret exposure, and **no** unauthorized production cutover.

---

## 2. Go-Live Readiness Matrix

| Area                                                   | Status                              | Evidence / Blocker                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dependency Security (`pnpm audit --prod`)              | PARTIALLY COMPLETE                  | Advisories reduced from **30** (`23` high, `7` moderate) to **3** (`1` high, `2` moderate) via Zod 4, NestJS 12, and Expo SDK 58 migrations                                                                                                                                                      |
| Zod Migration (`3.x → 4.6.7`)                          | COMPLETE                            | Upgraded in `packages/shared`, `apps/api`, `apps/mobile`; `8/8` typecheck, `5/5` shared, `23/23` API, `3/3` mobile tests pass                                                                                                                                                                    |
| NestJS Migration (`10.x → 11.2.12 → 12.6.3`)           | COMPLETE                            | Upgraded `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/jwt`, `@nestjs/cli`; `23/23` API tests (including raw-body webhook & auth) pass                                                                                                                                  |
| Expo Migration (`SDK 53 → 54 → 55 → 56 → 57 → 58.1.1`) | COMPLETE                            | Incremental SDK-by-SDK migration with `expo install --fix`, `3/3` mobile tests, `typecheck`, `lint`, and Android `.hbc` export passing (`19/20` `expo-doctor`)                                                                                                                                   |
| StoreSettings Initialization                           | COMPLETE                            | `StoreSettings(id=1)` initialized via Prisma `upsert` in staging `pk_groceries` DB and verified persisted with defaults (`pickupEnabled: true`, `deliveryEnabled: false`)                                                                                                                        |
| Admin Account Authorization Audit                      | PARTIALLY COMPLETE                  | Read-only audit of 3 active `ADMIN` accounts completed (masked); owner confirmation needed before deactivating the 2 API test admin accounts                                                                                                                                                     |
| Customer Website & Admin Staging Hosting (Vercel)      | BLOCKED — OWNER INPUT REQUIRED      | Awaiting Vercel hosting access / assigned HTTPS URLs                                                                                                                                                                                                                                             |
| Backend HTTPS Hosting (Render / Docker)                | BLOCKED — OWNER INPUT REQUIRED      | Local staging API healthy (`{"status":"ready","database":"connected"}`); public HTTPS endpoint awaits owner hosting provisioning                                                                                                                                                                 |
| Razorpay Payments                                      | BLOCKED — OWNER INPUT REQUIRED      | Code + HMAC raw-body webhook tests pass (`23/23` API suite); `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` unset in `.env`                                                                                                                                                 |
| SMTP / Email Notifications                             | BLOCKED — OWNER INPUT REQUIRED      | Outbox worker code + mocked tests pass; `SMTP_WEBHOOK_URL` / `SMTP_FROM` / SMTP credentials unset in `.env`                                                                                                                                                                                      |
| WhatsApp Cloud API                                     | BLOCKED — OWNER INPUT REQUIRED      | Meta WhatsApp adapter + phone normalization tests pass; `WHATSAPP_CLOUD_TOKEN` & `WHATSAPP_PHONE_NUMBER_ID` unset in `.env`                                                                                                                                                                      |
| Expo Push Notifications                                | BLOCKED — OWNER INPUT REQUIRED      | Expo Push worker + invalid-token cleanup tests pass; `EXPO_ACCESS_TOKEN` & FCM config unset in `.env`                                                                                                                                                                                            |
| GST & PDF Invoices                                     | BLOCKED — OWNER INPUT REQUIRED      | PDF 1.4 invoice & GSTIN validator tests pass; `BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_GSTIN` & tax confirmation await owner                                                                                                                                                         |
| Storage (Local / Optional S3/R2)                       | COMPLETE (Local) / OPTIONAL (S3/R2) | Local disk storage active (`STORAGE_PROVIDER=local`); S3 adapter tests pass (`23/23` API suite); S3/R2 credentials optional & pending                                                                                                                                                            |
| Android APK Build & Physical Device QA                 | PARTIALLY COMPLETE / BLOCKED        | SDK 58 Android JS export (`entry-8b15a77f752b32fc4794a1790fc9d12e.hbc`, `3.2MB`) verified; prior EAS build `d95c5a6f-badc-447a-a65e-d1cf5f0dfc67` preserved; physical device QA **BLOCKED** (`adb devices -l` = 0 attached devices); fresh EAS APK build awaits live HTTPS `EXPO_PUBLIC_API_URL` |
| Customer-to-Admin E2E Verification                     | COMPLETE                            | Playwright E2E `3/3` passed (`33.6s`) against isolated `pk_groceries_e2e` DB                                                                                                                                                                                                                     |
| Production Cutover                                     | BLOCKED — OWNER INPUT REQUIRED      | Staging release candidate verified; requires explicit owner release approval after staging credentials & HTTPS URLs are supplied                                                                                                                                                                 |

---

## 3. Security Advisory Migration Results

### 3.1 Before vs. After (`pnpm audit --prod`)

| Metric           | Before | After | Reduction      |
| ---------------- | ------ | ----- | -------------- |
| Total Advisories | 30     | 3     | **-27 (-90%)** |
| High             | 23     | 1     | **-22**        |
| Moderate         | 7      | 2     | **-5**         |
| Critical / Low   | 0      | 0     | 0              |

### 3.2 Resolved Advisories (27 Eliminated)

- **`@nestjs/core` (1 Moderate):** Resolved via NestJS `10.4.22 → 11.2.12 → 12.6.3`.
- **`zod` (1 High):** Resolved via Zod `3.24.x → 4.6.7`.
- **`tar` (18 High, 1 Moderate), `glob` (2 Moderate), `image-size` (2 High), `uuid` (1 Moderate), `minimatch` (partial):** Resolved via incremental Expo SDK `53 → 54 → 55 → 56 → 57 → 58.1.1` migration (`react@19.3.0`, `react-native@0.88.1`, `expo-router@58.0.34`).

### 3.3 Unresolved Advisories (3 Remaining)

| Package                  | Severity | Dependency Path                                                               | Fixed Version | Migration Blocker                                                                               | Recommended Next Action                                 |
| ------------------------ | -------- | ----------------------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `deepmerge-ts`           | High     | `packages/database > @prisma/client > prisma > @prisma/config > deepmerge-ts` | `>=8.0.0`     | Prisma `6.19.3` is latest stable line supporting current schema; Prisma 8 is `8.0.0-rc.40` (RC) | Upgrade Prisma when Prisma 8 stable GA is released      |
| `minimatch` (`<11.0.1`)  | Moderate | `apps/mobile > expo > @expo/fingerprint > minimatch`                          | `>=11.0.1`    | Internal build-time CLI dependency of `expo@58.1.1` (`@expo/fingerprint`)                       | Upgrade when Expo SDK 58/59 updates `@expo/fingerprint` |
| `minimatch` (`<=11.0.7`) | Moderate | `apps/mobile > expo > @expo/fingerprint > minimatch`                          | `>=11.0.8`    | Internal build-time CLI dependency of `expo@58.1.1` (`@expo/fingerprint`)                       | Upgrade when Expo SDK 58/59 updates `@expo/fingerprint` |

---

## 4. StoreSettings & Admin Authorization Audit

### 4.1 StoreSettings (`pk_groceries` Staging DB)

- Initialized `StoreSettings(id=1)` via Prisma `upsert` without overwriting any fields or fabricating fees/policies.
- Read-back verification from PostgreSQL:
  `{"id":1,"serviceablePincodes":[],"deliveryChargePaise":0,"minimumOrderPaise":0,"freeDeliveryAbovePaise":null,"estimatedDeliveryText":null,"pickupEnabled":true,"deliveryEnabled":false,"updatedAt":"2026-12-06T15:15:15.448Z"}`

### 4.2 Admin Accounts (Masked Read-Only Audit)

| ID                          | Name               | Masked Email             | Masked Phone    | Role    | Active | Authorization Status                                         |
| --------------------------- | ------------------ | ------------------------ | --------------- | ------- | ------ | ------------------------------------------------------------ |
| `cmx9zm48a0000rwgl5g69ihn4` | PK Groceries Admin | `a***@pkgroceries.local` | `********0000`  | `ADMIN` | `true` | Seeded admin — confirm keep or update                        |
| `cmxamc7n80000rwngu1el8v8d` | API Test Admin     | `a***@example.invalid`   | `*********9356` | `ADMIN` | `true` | Prior test admin — awaiting owner confirmation to deactivate |
| `cmxbf1cnr0000rw0tkk41zyru` | API Test Admin     | `a***@example.invalid`   | `*********8909` | `ADMIN` | `true` | Prior test admin — awaiting owner confirmation to deactivate |

No admin accounts were modified or deactivated.

---

## 5. Android Physical Device QA & Build Status

- **`adb devices -l` (executed once):** `List of devices attached` (0 devices). Physical-device QA is **BLOCKED** pending USB debugging setup (steps documented in `docs/FINAL_OWNER_INPUT_CHECKLIST.md`).
- **Expo Doctor (`apps/mobile`):** `19/20` checks passed (`@expo/dom-webview` optional peer at `55.0.6` vs `~58.0.2` in lockfile).
- **Android Export (`apps/mobile`):** `expo export --platform android` succeeded on SDK 58 (`_expo/static/js/android/entry-8b15a77f752b32fc4794a1790fc9d12e.hbc`, `3.2MB`).
- **EAS Identity Preserved:** Package `in.pkgroceries.customer`, EAS Project ID `cccc1cdf-8017-430b-85bd-ad027a7d805e`, Keystore `Build Credentials F0MFZxkktf`, prior preview APK build `d95c5a6f-badc-447a-a65e-d1cf5f0dfc67`. A new EAS preview/production APK should be built once the owner supplies the live HTTPS `EXPO_PUBLIC_API_URL`.

---

## 6. Final Consolidated Verification Evidence

| Check                                            | Result                                                                                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`                              | Passed (`All matched files use Prettier code style!`)                                                                                                                         |
| `pnpm typecheck`                                 | `8/8` tasks successful                                                                                                                                                        |
| `pnpm lint`                                      | `6/6` tasks successful                                                                                                                                                        |
| `pnpm test`                                      | `40/40` passed (`@pk-groceries/database`: 4, `@pk-groceries/shared`: 5, `@pk-groceries/api`: 23, `@pk-groceries/web`: 2, `@pk-groceries/admin`: 3, `@pk-groceries/mobile`: 3) |
| `pnpm build`                                     | `6/6` tasks successful (API NestJS 12 build, Web 17 routes, Admin 12 routes, Mobile SDK 58 Android export, Shared, Database)                                                  |
| `pnpm test:e2e`                                  | `3/3` Playwright Chromium journeys passed (`33.6s`) against isolated `pk_groceries_e2e` DB                                                                                    |
| `pnpm audit --prod`                              | `3` vulnerabilities (`2 moderate`, `1 high`, `0 critical`)                                                                                                                    |
| `npx expo-doctor`                                | `19/20` checks passed (`@expo/dom-webview` optional peer version note)                                                                                                        |
| `prisma validate` & `prisma migrate status`      | Schema valid; `11` migrations up to date on both `pk_groceries_e2e` (`127.0.0.1:5433`) and `pk_groceries` (`localhost:5432`)                                                  |
| `curl -s http://localhost:4000/api/health/ready` | `{"status":"ready","database":"connected"}`                                                                                                                                   |

---

## 7. Remaining Owner Actions Before Production Cutover

See `docs/FINAL_OWNER_INPUT_CHECKLIST.md` for the complete consolidated list:

1. Provide Vercel & Render/API hosting access and assigned HTTPS URLs.
2. Confirm which of the 3 `ADMIN` accounts should remain active.
3. Provide store support phone/email, serviceable pincodes, delivery fees, return policy, and GST registration details (if registered).
4. Supply Razorpay test keys, SMTP webhook/relay credentials, Meta WhatsApp Cloud credentials, Expo Push token, and optional S3/R2 storage keys.
5. Connect an Android device with USB debugging enabled for physical-device QA once the HTTPS staging API URL is live, then issue explicit final approval for production cutover.
