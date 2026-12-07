# Phase 1: Backend & Database Implementation Plan — PK Groceries

Created: 2026-12-06  
Status: **Awaiting Owner Review Before Phase 2 Execution**

## Execution Sequence

### Step 1 (Highest Priority Code Fix) — Fix Razorpay Webhook Raw-Body Verification

- **Files**: `apps/api/src/main.ts`, `apps/api/src/payments.controller.ts`, `apps/api/src/payments.test.ts`
- **Change**: Enable `rawBody: true` in `NestFactory.create(AppModule, { bufferLogs: true, rawBody: true })` and update `razorpayWebhook` to verify `request.rawBody?.toString('utf8') ?? JSON.stringify(body)` against `x-razorpay-signature`.
- **Verification**: Unit test with formatted/whitespace JSON payload + `pnpm --filter @pk-groceries/api test`.

### Step 2 (Low-Risk Hygiene) — Integration Test Admin Cleanup

- **Files**: `apps/api/test/api.integration.test.ts`
- **Change**: Ensure `after()` deletes the temporary `api-admin-*@example.invalid` and `api-test-*@example.invalid` users created during the run.
- **Verification**: `pnpm --filter @pk-groceries/api test` leaves 0 leftover test users.

### Step 3 (Conditional on Owner Input) — GST / Printable Invoice Endpoint

- **Files**: `apps/api/src/orders.controller.ts` (or `invoices.controller.ts`), `apps/web/app/orders/[id]/page.tsx`, `apps/admin/app/orders/page.tsx`
- **Change**: Add `GET /v1/orders/:id/invoice` with itemized subtotal, discount, delivery, and GST breakdown (if owner confirms GSTIN & tax rates).
- **Verification**: Integration test + Web/Admin print view check.

### Step 4 (External Credentials Required) — Staging Razorpay & Notification Verification

- **Dependency**: Owner populates test-mode `RAZORPAY_*`, `UPI_QR_IMAGE_URL`, `SMTP_*`, `EXPO_ACCESS_TOKEN`, `WHATSAPP_*` in `.env.staging.local`.
- **Verification**: Controlled test-mode Razorpay order + webhook + refund, and controlled test Email/Push/WhatsApp delivery.

### Step 5 (Staged Maintenance) — Major-Version Dependency Upgrades

- **Scope**: Separate isolated upgrades for `zod` (`3 -> 4`), `@nestjs/*` (`10 -> 11`), and Expo SDK (`53 -> 54+`).
- **Verification**: Full `pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e && pnpm audit --prod`.
