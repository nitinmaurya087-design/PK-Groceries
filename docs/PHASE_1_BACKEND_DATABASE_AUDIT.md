# Phase 1: Complete Backend & Database Audit — PK Groceries

Audit Date: 2026-12-06 (Inspection Only — No Code/DB Changes)  
Scope: `apps/api`, `packages/database`, `packages/shared`, and integration with `apps/web`, `apps/admin`, `apps/mobile`

---

## 1. Database & Migration Verification (`packages/database`)

- **Schema (`packages/database/prisma/schema.prisma`)**: Contains `34` tables across `11` enums (`UserRole`, `ProductUnit`, `OrderStatus`, `PaymentMethod`, `PaymentStatus`, `SalesChannel`, `PurchaseOrderStatus`, `PosShiftStatus`, `TicketStatus`, `DiscountType`, `NotificationChannel`, `NotificationStatus`).
- **Migrations**: All `11` migrations (`20261205000000_init` through `20261206101153_add_razorpay_payment_method`) are applied and up to date on both local PostgreSQL 16 (`pk_groceries`) and Docker staging PostgreSQL (`pk-groceries-postgres-1`, `11` completed rows in `_prisma_migrations`).
- **Constraints & Transactions**: Transactions (`$transaction`) protect order creation, cancellation, refunds, purchase receiving, and POS sales; `Idempotency-Key` guards prevent duplicate orders, POS sales, and receipts.
- **Seed & Admin Account (`packages/database/prisma/seed.ts`)**:
  - Local DB holds `13` categories, `53` products (`52` `isDemo = true` with `stockQty = 0`), `2` orders, and `3` `ADMIN` users (`admin@pkgroceries.local` + 2 leftover `api-admin-*@example.invalid` rows from integration test runs).
  - `seed.ts` only creates an admin when `ADMIN_EMAIL`, `ADMIN_PHONE`, and `ADMIN_PASSWORD` (>= 12 chars) are set, and does not overwrite `passwordHash` on existing admins.

---

## 2. Backend API Verification (`apps/api`)

- **Controllers (`18`)**: `addresses`, `admin-orders`, `admin`, `auth`, `cart`, `catalog`, `coupons`, `crm`, `health`, `inventory`, `notifications`, `orders`, `payments`, `pos`, `purchases`, `reports`, `store`, `wishlist`.
- **Security**: `helmet()`, `ValidationPipe({ whitelist: true, transform: true, forbidUnknownValues: true })`, `ThrottlerModule` (`100` req/60s/IP; `8` req/60s on `/v1/auth/register` & `/login`), `AuthGuard` + `RolesGuard`, `bcryptjs` (cost 12), `AuthSession` + `SessionRefreshToken` rotation, and strict `security-config.ts` (`CORS_ORIGINS`, `TRUSTED_HOSTS`, `REQUIRE_HTTPS`).
- **Cross-App Parity**: `apps/web`, `apps/admin`, and `apps/mobile` all consume the same `apps/api` + PostgreSQL database (no mock backend).

---

## 3. Identified Issues (Exact File/Module, Evidence & Severity)

### Issue 1 — Razorpay Webhook Verifies `JSON.stringify(body)` Instead of Raw Request Bytes

- **File/Module**: [payments.controller.ts](file:///Users/nitinmaurya/PK-Groceries/apps/api/src/payments.controller.ts#L224-L227), [main.ts](file:///Users/nitinmaurya/PK-Groceries/apps/api/src/main.ts#L10)
- **Problem**: `razorpayWebhook` hashes `JSON.stringify(body)` instead of `req.rawBody`, and `NestFactory.create` does not enable `{ rawBody: true }`. Any whitespace or key-order difference in Razorpay's payload will fail HMAC-SHA256 verification with `401`.
- **Severity**: **High**
- **Proposed Fix**: Enable `rawBody: true` in `NestFactory.create(AppModule, { bufferLogs: true, rawBody: true })` and verify `req.rawBody.toString('utf8')` (falling back to `JSON.stringify(body)` only if `rawBody` is absent in unit calls).
- **Dependencies**: None.
- **Verification Test**: Add integration/unit test signing a pretty-printed / differently formatted JSON payload with `verifyRazorpaySignature` and posting raw bytes to `/api/v1/payments/razorpay/webhook`.

### Issue 2 — External Payment & Notification Credentials Unconfigured

- **File/Module**: `.env`, `.env.staging.local`, [payments.controller.ts](file:///Users/nitinmaurya/PK-Groceries/apps/api/src/payments.controller.ts), [notifications-worker.service.ts](file:///Users/nitinmaurya/PK-Groceries/apps/api/src/notifications-worker.service.ts)
- **Problem**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `UPI_QR_IMAGE_URL`, `SMTP_*`, `EXPO_ACCESS_TOKEN`, `WHATSAPP_CLOUD_TOKEN`, and `WHATSAPP_PHONE_NUMBER_ID` are unset; live/test-mode payment and notification delivery are blocked.
- **Severity**: **Critical** (Launch Blocker — external configuration)
- **Proposed Fix**: Populate test-mode credentials in `.env.staging.local` (and production secrets at deploy time) and run controlled staging verification.
- **Dependencies**: Issue 1 (for Razorpay webhook verification).
- **Verification Test**: Test-mode Razorpay order + webhook + refund, and controlled test Email/Push/WhatsApp delivery.

### Issue 3 — GST / PDF Invoice Generation Not Implemented

- **File/Module**: `apps/api/src/` (`orders.controller.ts`, `pos.controller.ts`)
- **Problem**: No invoice number sequence, GST tax breakdown, or PDF/printable invoice endpoint exists (`grep -i invoice` returns 0 matches).
- **Severity**: **Medium** (Business Requirement — confirm with owner whether required for launch)
- **Proposed Fix**: Add `GET /v1/orders/:id/invoice` returning structured GST/itemized invoice data (and printable/PDF view on Web/Admin).
- **Dependencies**: Owner GSTIN and tax-rate confirmation.
- **Verification Test**: Unit + integration test asserting itemized totals and tax math on `GET /api/v1/orders/:id/invoice`.

### Issue 4 — S3 Object Storage Provider Not Implemented

- **File/Module**: [storage.service.ts](file:///Users/nitinmaurya/PK-Groceries/apps/api/src/storage.service.ts#L54-L63)
- **Problem**: `STORAGE_PROVIDER=s3` throws `503 ServiceUnavailableException` (`Direct S3 upload requires presigned upload configuration`); only local disk (`uploads/products`) is implemented, which requires a persistent Docker volume in multi-deploy setups.
- **Severity**: **Medium**
- **Proposed Fix**: Either document persistent volume mount for `apps/api/uploads` in single-node deployment or implement S3/R2 SDK upload in `StorageService`.
- **Dependencies**: Production hosting/storage choice.
- **Verification Test**: Upload + fetch `GET /v1/uploads/products/:fileName` across container restart.

### Issue 5 — Residual Dependency Advisories (`pnpm audit`)

- **File/Module**: `package.json`, `apps/api/package.json`, `apps/mobile/package.json`, `packages/database/package.json`
- **Problem**: `32` total advisories (`30` `--prod`, `0` critical) remain, requiring major-version upgrades (`zod 4`, `@nestjs/core 11`, Expo SDK 54+, Prisma CLI `deepmerge-ts`).
- **Severity**: **Medium** (build/CLI and major framework upgrades)
- **Proposed Fix**: Execute staged major-upgrade plan in dedicated PRs with full regression testing.
- **Dependencies**: None.
- **Verification Test**: `pnpm audit --prod`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:e2e`.

### Issue 6 — Leftover Integration-Test Admin Rows in Local DB

- **File/Module**: Local `pk_groceries` PostgreSQL `User` table (`api-admin-*@example.invalid`)
- **Problem**: Two `api-admin-*@example.invalid` rows remain from earlier `api.integration.test.ts` runs.
- **Severity**: **Low**
- **Proposed Fix**: Clean up `api-admin-*@example.invalid` in `api.integration.test.ts` `after` hook (if missing) without touching `admin@pkgroceries.local`.
- **Dependencies**: None.
- **Verification Test**: Re-run `pnpm --filter @pk-groceries/api test` and confirm zero leftover `api-admin-*` rows.

---

## Single Highest-Priority Backend/Database Issue to Fix First

**Issue 1 — Razorpay Webhook Raw-Body Signature Verification** (`apps/api/src/main.ts` + `apps/api/src/payments.controller.ts`): Because `JSON.stringify(body)` does not preserve Razorpay's exact raw HTTP payload bytes, real Razorpay webhooks will fail `401` signature verification in test and live modes until `rawBody: true` is enabled and verified against `req.rawBody`.
