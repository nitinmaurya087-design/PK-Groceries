# Razorpay Integration Report — PK Groceries

## Scope & Architecture

Razorpay online payment support was added cleanly alongside existing `COD` and `UPI_MANUAL` payment methods without breaking idempotency or server-side order pricing.

## Database & Shared Validation

- **Migration `20261206101153_add_razorpay_payment_method`**: Added `RAZORPAY` to the `PaymentMethod` enum in `packages/database/prisma/schema.prisma`.
- **Shared Schema (`packages/shared/src/index.ts`)**: Added `'RAZORPAY'` to `createOrderSchema.paymentMethod`.

## Backend Implementation

- `apps/api/src/store.controller.ts`: `GET /v1/store/checkout-config` now exposes `razorpayEnabled` based on server configuration so clients only surface Razorpay when credentials are configured.
- `apps/api/src/orders.controller.ts`: `POST /v1/orders` rejects `RAZORPAY` with HTTP `503` when Razorpay credentials are not configured, preventing broken checkouts.
- `apps/api/src/payments.controller.ts`:
  - Implemented `verifyRazorpayPaymentSignature` (`HMAC-SHA256` over `order_id|payment_id`).
  - Added `POST /v1/payments/razorpay/verify` for client payment confirmation.
  - Added `payment.failed` and `refund.processed` handling in the Razorpay webhook handler.
  - Added idempotent reuse of `created` Razorpay orders to avoid duplicate gateway orders on retries.

## Web & Mobile Checkout

- `apps/web/components/checkout-form.tsx`: Added Razorpay payment option (when enabled), dynamic `checkout.js` script loader, modal payment handler calling `POST /v1/payments/razorpay/verify`, and failure/dismissal error handling.
- `apps/mobile/app/checkout.tsx`: Added `UPI_MANUAL` delivery option and fixed `fulfilment !== 'PICKUP'` delivery/minimum order checks.

## Verification

- `apps/api/src/payments.test.ts` (2/2 tests passed):
  - `verifyRazorpaySignature accepts valid HMAC-SHA256 and rejects tampered payloads`
  - `verifyRazorpayPaymentSignature verifies order_id|payment_id HMAC-SHA256`
- Live payment transactions were not executed (no live Razorpay credentials in `.env`).
