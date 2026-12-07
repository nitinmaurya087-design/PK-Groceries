# Razorpay Verification Report — PK Groceries

Updated: 2026-12-06

## Offline & Staging Guard Verification — **VERIFIED**

- `packages/database/prisma/schema.prisma`: `RAZORPAY` in `PaymentMethod` enum (migration `20261206101153_add_razorpay_payment_method`).
- `apps/api/src/payments.controller.ts`: HMAC-SHA256 webhook signature (`verifyRazorpaySignature`) and checkout signature (`verifyRazorpayPaymentSignature`) verification, `payment.failed` and `refund.processed` webhook handling, and idempotent `created` order reuse.
- `apps/api/src/payments.test.ts` (2/2) and `apps/api/src/order-pricing.test.ts` (4/4): **VERIFIED**.
- Staging `GET /api/v1/store/checkout-config`: returns `"razorpayEnabled":false` when credentials are unconfigured; `POST /v1/orders` rejects `RAZORPAY` with HTTP `503`.

## Test-Mode Provider Verification — **BLOCKED**

- `.env` and `.env.staging.local` do not contain `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, or `RAZORPAY_WEBHOOK_SECRET`.
- **Setup Checklist**:
  1. Add Razorpay Test Mode `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` to `.env.staging.local`.
  2. Point Razorpay Test Webhook to `<staging-https-url>/api/v1/payments/razorpay/webhook` (`payment.captured`, `payment.failed`, `refund.processed`).
  3. Run a controlled test-mode order, signature verification, duplicate webhook replay, and failure test.
