# PK Groceries — Backend & Database Audit

Audit Date: 2026-12-06

## 1. Backend Architecture (`apps/api`)

- **Framework**: NestJS 10 (`18` controllers in `apps/api/src/*.controller.ts`) with global `ValidationPipe({ whitelist: true, transform: true, forbidUnknownValues: true })`, `ApiExceptionFilter`, `helmet()`, strict `CORS_ORIGINS` / `TRUSTED_HOSTS` / `REQUIRE_HTTPS` in `main.ts` and `security-config.ts`.
- **Rate Limiting**: `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])` via `APP_GUARD`. Verified at 10-VU burst (`99.18%` HTTP 429) and 100-VU multi-client (`100.00%` HTTP 200, `367.12 req/s`, `p95 = 52.61 ms` after `CatalogController.products` `Promise.all` optimization).
- **Auth & Sessions**: `bcryptjs` password hashing, `JwtModule` (10m access tokens), `AuthSession` + `SessionRefreshToken` rotation, `AuthGuard` & `RolesGuard` (`ADMIN`, `STAFF`, `CUSTOMER`).
- **Payments & Notifications**:
  - `PaymentsController`: HMAC-SHA256 verification (`verifyRazorpaySignature`, `verifyRazorpayPaymentSignature`), `payment.failed` & `refund.processed` webhooks, idempotent order reuse; rejects unconfigured `RAZORPAY` with HTTP `503`.
  - `NotificationsWorkerService`: `FOR UPDATE SKIP LOCKED` claiming, exponential backoff, max 5 attempts dead-lettering; real delivery `BLOCKED_BY_EXTERNAL_CREDENTIALS`.

## 2. Database & Prisma (`packages/database`)

- **Connectivity & Migrations**: PostgreSQL 16 (`localhost:5432/pk_groceries` and Docker `pk-groceries-postgres-1`), **11 migrations** applied, `prisma validate` and `prisma migrate status` pass.
- **Schema Integrity**: `34` tables verified via isolated `pg_dump -Fc` -> `pg_restore` test. Transactions used for order creation, cancellation, refunds, purchase receiving, and POS sales; `Idempotency-Key` protection on orders, POS, and receipts.
- **Seed & Admin Account (`packages/database/prisma/seed.ts`)**:
  - Current DB counts: `13` categories, `53` products (`52` `isDemo = true` with `stockQty = 0`), `2` orders, `3` `ADMIN` users (`admin@pkgroceries.local` + 2 leftover `api-admin-*@example.invalid` test rows).
  - `seed.ts` only creates an admin if `ADMIN_EMAIL`, `ADMIN_PHONE`, and `ADMIN_PASSWORD` (>= 12 chars) are set, and its `update` clause intentionally does not overwrite `passwordHash`. Since `.env` / `.env.staging.local` omit `ADMIN_*`, automated scripts cannot log in as `admin@pkgroceries.local` without owner credentials.

## 3. Environment & Security Gaps

- **Missing Provider Keys** in `.env` and `.env.staging.local`: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `UPI_QR_IMAGE_URL`, `SMTP_*`, `EXPO_ACCESS_TOKEN`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.
- **Dependency Audit**: `32` advisories (`0 crit`, `24 high`, `8 mod`); `--prod`: `30` (`0 crit`, `23 high`, `7 mod`) — major-upgrade plan (`zod 4`, `@nestjs/core 11`, Expo SDK 54+, Prisma CLI) required.
- **Missing Business Module**: GST-compliant tax invoice / PDF generation is `NOT_IMPLEMENTED`.
