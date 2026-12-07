# Phase 1 Implementation Report: Razorpay Raw-Body Webhook Fix

Date: 2026-12-06

## 1. Root Cause

- `apps/api/src/main.ts` initialized NestJS without `{ rawBody: true }`.
- `apps/api/src/payments.controller.ts` (`razorpayWebhook`) computed the HMAC-SHA256 signature from `JSON.stringify(body)` instead of the exact raw HTTP request bytes. Any whitespace, indentation, or key-order difference between Razorpay's raw webhook payload and `JSON.stringify(body)` would cause valid webhooks to fail with `401 Invalid Razorpay webhook signature.`.

## 2. Files Changed & Exact Implementation

- [main.ts](file:///Users/nitinmaurya/PK-Groceries/apps/api/src/main.ts#L10): Enabled `rawBody: true` in `NestFactory.create(AppModule, { bufferLogs: true, rawBody: true })` (no second body parser introduced; normal JSON parsing preserved).
- [payments.controller.ts](file:///Users/nitinmaurya/PK-Groceries/apps/api/src/payments.controller.ts#L34-L45):
  - Updated `verifyRazorpaySignature(rawBody: string | Buffer, signature: string, secret: string)` to accept `Buffer | string` and reject empty/missing `rawBody`.
  - Updated `razorpayWebhook` to type `@Req() request: RawBodyRequest<{ rawBody?: Buffer }>`, validate `request.rawBody && request.rawBody.length > 0` (throwing `UnauthorizedException` if missing, with no `JSON.stringify(body)` fallback), and verify `request.rawBody` against `x-razorpay-signature` using `timingSafeEqual`.
- [payments.test.ts](file:///Users/nitinmaurya/PK-Groceries/apps/api/src/payments.test.ts): Added unit and NestJS HTTP `rawBody: true` tests covering Buffer/string HMAC verification, tampered/empty payloads, missing `rawBody` rejection, pretty-printed/reordered JSON raw bytes, duplicate webhook idempotency (`{ duplicate: true }`), invalid signature (`401`), and normal JSON endpoint functionality.

## 3. Tests Executed & Results

- `pnpm --filter @pk-groceries/api test`: **14/14 passed** (including all new raw-body webhook tests and `api.integration.test.ts`).
- `pnpm format:check`, `pnpm --filter @pk-groceries/api typecheck`, `pnpm lint` (6/6), `pnpm test` (25/25 across all workspaces), and `pnpm build` (6/6): **all passed**.

## 4. Security Considerations

- HMAC comparison uses `crypto.timingSafeEqual` on equal-length digests.
- Missing `rawBody` fails closed (`401 UnauthorizedException`) without falling back to `JSON.stringify(body)`.
- `RAZORPAY_WEBHOOK_SECRET` is never logged or returned in responses.

## 5. Remaining Razorpay Test-Mode Requirements

- Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` (test mode) in `.env.staging.local` and register the staging HTTPS `/api/v1/payments/razorpay/webhook` URL in Razorpay Dashboard to run an end-to-end test-mode transaction.
