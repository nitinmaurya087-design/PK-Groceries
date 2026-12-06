# Security & Performance Report — PK Groceries

## Security Controls Verified

- **Production HTTP/Host Guards**: `apps/api/src/main.ts` enforces `isAllowedHost` and `requireHttps` (`X-Forwarded-Proto: https` behind trusted proxies) in production mode. Verified in `security-config.test.ts` (3/3 passed) and `api.integration.test.ts` (where `GET /api/v1/uploads/products/:fileName` requires `X-Forwarded-Proto: https` when `NODE_ENV=production`).
- **Payment Signature Verification**: `verifyRazorpaySignature` and `verifyRazorpayPaymentSignature` use HMAC-SHA256 verification (`payments.test.ts` 2/2 passed).
- **Upload Validation**: `StorageService` (`storage.service.ts`) enforces 2 MB max size, MIME allowlist (`image/png`, `image/jpeg`, `image/webp`), magic-byte verification, UUID filenames, `basename` sanitization, and `X-Content-Type-Options: nosniff` on image responses (`storage.test.ts` 1/1 passed).
- **Order Pricing & Idempotency**: Server-side integer paise calculation (`order-pricing.test.ts`) and idempotent `created` Razorpay order reuse.
- **Secrets Hygiene**: `.env` was not modified, printed, or committed.

## Performance & Load Testing

- **Worker Concurrency**: `NotificationsWorkerService` claims outbox rows with `FOR UPDATE SKIP LOCKED` and exponential backoff (`notifications-worker.test.ts` 2/2 passed).
- **Load Testing (`k6`)**: `k6` is **not installed** in this environment; no load test was executed.
