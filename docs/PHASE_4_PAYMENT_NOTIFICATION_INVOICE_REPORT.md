# PK Groceries — Phase 4 Payment, Notification, Invoice & Storage Report

## 1. Payment Implementation Status

- **Server-side Razorpay Order Creation, Verification & Webhook (`apps/api/src/payments.controller.ts`)**: **COMPLETE (Code & Mocked/Test-Mode Verification)** / **BLOCKED — OWNER INPUT REQUIRED (Live/Test Gateway Credentials for End-to-End External Run)**
  - `POST /v1/payments/razorpay/create-order`: Validates `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`, verifies customer ownership, reuses existing `created` gateway order for the same amount, and persists `PaymentTransaction`.
  - `POST /v1/payments/razorpay/verify`: Verifies HMAC-SHA256 `${razorpayOrderId}|${razorpayPaymentId}`, checks order ownership and gateway order match, enforces idempotency (`rzp-verify:${razorpayPaymentId}`), updates `paymentStatus: 'PAID'` and `status: 'CONFIRMED'` transactionally, and creates `OrderEvent`.
  - `POST /v1/payments/razorpay/webhook`: Verifies raw-body HMAC-SHA256 signature (`rawBody: true`), protects against duplicate events (`rzp:${eventId}`), handles `payment.captured`, `payment.failed`, and `refund.processed` (now also updating `order.paymentStatus = 'REFUNDED'` on full refund, creating `OrderEvent`, and enqueuing `ORDER_REFUNDED` notification).
- **Razorpay Test-Mode Automated Tests (`apps/api/src/payments.test.ts`)**: **COMPLETE** — Verified raw-body signature validation, duplicate webhook protection, invalid signature rejection (`401`), mocked `createRazorpayOrder`, `verifyRazorpayPayment` idempotency, and `refund.processed` webhook order update.

## 2. Razorpay Verification Status

- Raw-body webhook signature verification and test-mode payment/refund flows are **COMPLETE** in code and unit tests.
- Actual external Razorpay API checkout/webhook delivery remains **BLOCKED — OWNER INPUT REQUIRED** until `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` (test or live mode) are supplied by the owner. No live payments were initiated.

## 3. UPI Readiness

- **Manual UPI QR & Reference Workflow (`apps/api/src/payments.controller.ts`, `apps/web/components/checkout-form.tsx`)**: **COMPLETE (Code & Validation)** / **BLOCKED — OWNER INPUT REQUIRED (`UPI_QR_IMAGE_URL`)**
  - `GET /v1/payments/methods` enables `manualUpi` only when `StoreSettings.deliveryEnabled` is true AND `UPI_QR_IMAGE_URL` is configured; returns `upiQrImageUrl` and `upiInstructions` only when configured (never inventing a merchant ID, QR image, or VPA).
  - Added `POST /v1/payments/upi/reference` (customer-authenticated) to record customer-submitted UTR/reference numbers on `UPI_MANUAL` orders (`PaymentTransaction` with `status: 'pending_verification'` + `OrderEvent`) **without** automatically marking `paymentStatus = 'PAID'` (staff verification in `/orders` remains mandatory).

## 4. Email, Push & WhatsApp Readiness

- **Outbox Enqueueing (`apps/api/src/notifications.service.ts`)**: **COMPLETE**
  - `enqueueOrderNotification` now enqueues `IN_APP`, `EMAIL`, `PUSH`, and `WHATSAPP` outbox rows (marking unconfigured external channels as `SKIPPED_UNCONFIGURED` so checkout never fails when provider credentials are absent).
  - Wired order notifications into customer order cancellation (`apps/api/src/orders.controller.ts`), admin payment review / status updates / refunds (`apps/api/src/admin-orders.controller.ts`), and Razorpay refund webhooks (`apps/api/src/payments.controller.ts`).
- **Email Provider (SMTP Relay via `SMTP_WEBHOOK_URL`)**: **COMPLETE (Adapter & Mocked Tests)** / **BLOCKED — OWNER INPUT REQUIRED (`SMTP_WEBHOOK_URL`, `SMTP_FROM`, optional `SMTP_WEBHOOK_SECRET`)**
- **Expo Push Notifications (`apps/api/src/notifications-worker.service.ts`, `apps/api/src/notifications.controller.ts`)**: **COMPLETE (Adapter, Token Registration/Unregistration, Stale Token Cleanup & Mocked Tests)** / **BLOCKED — OWNER INPUT REQUIRED (`EXPO_ACCESS_TOKEN`)**
  - Added `DELETE /v1/notifications/push-token` for customer token removal.
  - Updated `PUSH` dispatcher to parse Expo ticket responses and delete `DeviceNotRegistered` tokens from `PushDeviceToken`.
- **WhatsApp Business Cloud API (`apps/api/src/notifications-worker.service.ts`)**: **COMPLETE (Adapter, Phone Formatting, Template Support & Mocked Tests)** / **BLOCKED — OWNER INPUT REQUIRED (`WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, approved `WHATSAPP_TEMPLATE_NAME`)**
  - Added `formatWhatsAppPhone` normalization (e.g., 10-digit Indian numbers -> `91XXXXXXXXXX`) and optional `WHATSAPP_TEMPLATE_NAME` / `WHATSAPP_TEMPLATE_LANG` support.
- No real emails, push notifications, or WhatsApp messages were sent.

## 5. Invoice and PDF Implementation

- **PDF Invoice Generator (`apps/api/src/pdf-invoice.ts`, `apps/api/src/pdf-invoice.test.ts`)**: **COMPLETE**
  - Pure TypeScript `%PDF-1.4` generator producing downloadable invoices with `INV-${orderNumber}`, invoice date, order reference, channel, payment method/status, customer & delivery address, line items with variants, unit price, line total, subtotal, delivery, discount, taxable value & CGST/SGST breakdown (when configured), final payable total, and refunds.
  - Customer endpoint: `GET /v1/orders/:id/invoice.pdf` (strictly scoped to `userId: user.sub`).
  - Admin endpoint: `GET /v1/admin/orders/:id/invoice.pdf` (`ADMIN` / `STAFF`).
  - Download links added to customer order detail (`apps/web/app/orders/[id]/page.tsx`) and admin orders (`apps/admin/app/orders/page.tsx`).

## 6. GST Configuration Requirements

- **Strict GST Validation (`getInvoiceBusinessConfig`, `assertGstInvoiceReady`)**: **COMPLETE (Validation)** / **BLOCKED — OWNER INPUT REQUIRED (Statutory Business Details)**
  - Validates `BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, and 15-character Indian `BUSINESS_GSTIN` (`^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$`), plus optional `BUSINESS_DEFAULT_GST_RATE_PERCENT` (0–28).
  - Requesting `?gst=true` when GST configuration is incomplete throws `409 Conflict`, preventing issuance of legally incomplete GST invoices. Standard downloads clearly label `NON-GST - GSTIN NOT CONFIGURED` until statutory details are supplied.

## 7. Storage Provider Status

- **Local Disk Storage & S3-Compatible SigV4 Adapter (`apps/api/src/storage.service.ts`, `apps/api/src/storage.test.ts`)**: **COMPLETE (Local Active + S3 SigV4 Adapter & Mocked Tests)** / **BLOCKED — OWNER INPUT REQUIRED (S3 Bucket/Credentials if switching from local disk)**
  - Implemented AWS Signature Version 4 (`AWS4-HMAC-SHA256`) `PUT` / `GET` / `DELETE` requests for S3-compatible providers (`STORAGE_PROVIDER=s3`).
  - Added `visibility: 'public' | 'private'` handling so private files (`private/<uuid>.<ext>`) never return a public URL (`url: ''`).
  - Preserved local disk storage (`STORAGE_PROVIDER=local`) as default and kept PNG/JPEG/WEBP magic-byte and 2 MB size validation.

## 8. Tests and Builds

Executed after final edits (`task-1577`, exited `0`):

- `pnpm format` & `pnpm format:check`: Passed
- `pnpm typecheck`: Passed (all workspace packages)
- `pnpm lint`: Passed (all workspace packages)
- `pnpm test`: Passed (**36/36** tests across 6 packages):
  - `@pk-groceries/shared:test`: `5/5` passed
  - `@pk-groceries/database:test`: `4/4` passed
  - `@pk-groceries/mobile:test`: `2/2` passed
  - `@pk-groceries/web:test`: `2/2` passed
  - `@pk-groceries/admin:test`: `2/2` passed
  - `@pk-groceries/api:test`: `21/21` passed (including `api.integration.test.ts` against PostgreSQL)
- `pnpm build`: Passed (`6/6` packages built: `shared`, `database`, `api`, `web`, `admin`, `mobile`)
- Prisma schema & migrations: Unchanged (`pg_staging_data` preserved).

## 9. Files Changed

- `apps/api/src/payments.controller.ts`
- `apps/api/src/payments.test.ts`
- `apps/api/src/notifications.service.ts`
- `apps/api/src/notifications-worker.service.ts`
- `apps/api/src/notifications-worker.test.ts`
- `apps/api/src/notifications.controller.ts`
- `apps/api/src/orders.controller.ts`
- `apps/api/src/admin-orders.controller.ts`
- `apps/api/src/pdf-invoice.ts` (new)
- `apps/api/src/pdf-invoice.test.ts` (new)
- `apps/api/src/storage.service.ts`
- `apps/api/src/storage.test.ts`
- `apps/web/app/orders/[id]/page.tsx`
- `apps/admin/app/orders/page.tsx`
- `docs/PHASE_4_PAYMENT_NOTIFICATION_INVOICE_REPORT.md` (this report)

## 10. Security Findings

- Customer invoice download (`GET /v1/orders/:id/invoice.pdf`) enforces `AuthGuard` and `where: { id, userId: user.sub }`.
- Customer UPI reference submission (`POST /v1/payments/upi/reference`) enforces order ownership and never updates `paymentStatus` to `PAID`.
- Push token unregistration (`DELETE /v1/notifications/push-token`) is scoped to `userId: user.sub`.
- S3 adapter signs requests server-side and never logs credentials or exposes private file URLs.

## 11. Exact Owner Inputs & Credentials Still Required

1. **Razorpay**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (test credentials first, then live).
2. **Manual UPI**: `UPI_QR_IMAGE_URL` (and enable delivery + serviceable pincodes in Admin Settings).
3. **Email**: `SMTP_WEBHOOK_URL`, `SMTP_FROM` (and optional `SMTP_WEBHOOK_SECRET`).
4. **Expo Push**: `EXPO_ACCESS_TOKEN`.
5. **WhatsApp**: `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, approved `WHATSAPP_TEMPLATE_NAME` (optional `WHATSAPP_TEMPLATE_LANG`).
6. **GST Invoices**: `BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_GSTIN`, `BUSINESS_DEFAULT_GST_RATE_PERCENT`.
7. **S3 Storage (if replacing local disk)**: `STORAGE_PROVIDER=s3`, `STORAGE_S3_BUCKET`, `STORAGE_S3_ENDPOINT`, `STORAGE_S3_REGION`, `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`, optional `STORAGE_S3_PUBLIC_BASE_URL`.

## 12. Remaining Bugs and Blockers

- External live/test provider calls (Razorpay checkout, real SMTP/Expo/WhatsApp delivery, real S3 bucket upload) remain **BLOCKED — OWNER INPUT REQUIRED** until the owner configures the corresponding credentials.
- Physical Android device QA remains **BLOCKED — OWNER INPUT REQUIRED** until `EXPO_PUBLIC_API_URL` is configured with an HTTPS staging URL and tested on a connected device.
