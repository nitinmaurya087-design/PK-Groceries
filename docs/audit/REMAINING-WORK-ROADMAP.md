# PK Groceries — Remaining Work Roadmap

Ordered by strict dependency and launch priority.

## Phase A — Immediate Workspace & Environment Repair (Prerequisite for everything)

1. **Restore `.env` local configuration:** Add `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_PASSWORD` back to `.env` (keeping the LAN URLs if needed for mobile) so `prisma validate`, `api.integration.test.ts`, and `test:e2e` run.
2. **Resolve uncommitted working tree:** Run `pnpm format` on `apps/mobile/app.json` and review/commit `apps/mobile/app.json` (`eas init` `projectId`) and `docker-compose.staging.yml` (`NODE_ENV` default).

## Phase B — Close UI-to-API Gaps (High-Value Store Operations)

3. **Admin Order Refund UI (`apps/admin/app/orders/page.tsx`):** Add refund form/action wired to `POST /v1/admin/orders/:id/refund`.
4. **Admin Bulk CSV Import UI (`apps/admin/app/products/page.tsx`):** Add CSV parser/uploader wired to `POST /v1/admin/products/import` + `brand` field in product create/edit.
5. **Admin Delivery Threshold & Coupon Fields (`apps/admin/app/settings/page.tsx`, `apps/admin/app/coupons/page.tsx`):** Add inputs for `freeDeliveryAbovePaise`, `estimatedDeliveryText`, `maxDiscountPaise`, `expiresAt`, `usageLimit`.
6. **POS Printable Receipt (`apps/admin/app/pos/page.tsx`):** Wire `GET /v1/admin/pos/sales/:id/receipt` into a printable receipt modal.
7. **Web Search Suggestions & Brand Filter (`apps/web/app/search/page.tsx`):** Wire `GET /v1/products/suggestions` and `brand` filter.

## Phase C — Payment, Notification & Media Completion

8. **Notification Dispatch Worker (`apps/api`):** Add a background processor/cron that drains `PENDING` rows in `NotificationOutbox` via `nodemailer` (SMTP), Expo Push API, and WhatsApp Cloud API when credentials are configured.
9. **Razorpay Frontend Checkout (`apps/web/components/checkout-form.tsx`, `apps/mobile/app/checkout.tsx`):** Add Razorpay checkout UI + Mobile `UPI_MANUAL` support.
10. **Object Storage Image Upload (`apps/api`, `apps/admin`):** Add presigned S3/R2 upload endpoint and Admin product image uploader.

## Phase D — Grocery Completeness (Post-Launch / V1.1)

11. **Product Variants (`ProductVariant`):** Support pack sizes/weights (e.g., 500g, 1kg, 5kg) with per-variant SKU, price, and stock.
12. **Password Reset & Contact Verification:** Email/SMS OTP verification and forgot-password flow.
13. **Consent-Based Marketing (`User.marketingOptIn`):** Customer opt-in toggle and Admin campaign builder.

## Phase E — Real-World QA, Staging & Launch

14. **Android Runtime QA:** Run `docs/ANDROID_QA_PROCEDURE.md` on a real Android device or emulator (or build preview APK via `eas build`).
15. **Owner Data Entry:** Import real PK Groceries catalogue, prices, stock, and configure Musafirkhana/Amethi delivery pincodes & charges.
16. **Staging Deployment & k6 Load Testing:** Bring up `docker-compose.staging.yml`, run `loadtests/pk-groceries-k6.js` at 50–500 VUs, and verify backup/restore on staging.
