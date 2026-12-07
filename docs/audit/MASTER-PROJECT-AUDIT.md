# PK Groceries — Master Project Audit

**Audit date:** 2026-12-06  
**Repository:** `/Users/nitinmaurya/PK-Groceries` (`main` at `7b71b48`)  
**Audit scope:** Full read-only inspection of `apps/web`, `apps/admin`, `apps/mobile`, `apps/api`, `packages/database`, `packages/shared`, `e2e`, `loadtests`, `scripts`, and root/CI configuration. No source code, database records, or configs were modified during this audit.

## 1. Overall Implementation Status

PK Groceries has a substantial, real database-backed monorepo foundation (Next.js 15 customer web & admin dashboard, Expo SDK 53 Android app, NestJS 10 API, PostgreSQL + Prisma with 9 migrations, shared Zod schemas). However, **it is not production-ready yet**, and several important operational gaps and local environment regressions were found during this audit:

1. **Local `.env` regression**: `.env` currently contains only 4 URL keys (`API_URL`, `NEXT_PUBLIC_API_URL`, `ADMIN_API_URL`, `EXPO_PUBLIC_API_URL`). `DATABASE_URL` and `JWT_SECRET` are absent from `.env`, causing `prisma validate` and DB-backed tests (`api.integration.test.ts`, `test:e2e`) to fail in the current workspace state unless `DATABASE_URL` is injected externally.
2. **Uncommitted working tree changes**: `apps/mobile/app.json` (modified with EAS `projectId` and `owner`, which currently fails `pnpm format:check`) and `docker-compose.staging.yml` (`NODE_ENV: ${NODE_ENV:-production}`) have uncommitted edits.
3. **UI-to-API gaps**: Several backend endpoints exist without corresponding frontend UIs (e.g., Admin order Refund UI, Admin CSV bulk import UI, Admin free-delivery threshold settings UI, Web search suggestions dropdown, Web/Mobile Razorpay checkout UI, Mobile Manual UPI UI).
4. **Unverified external runtime**: Android emulator/device runtime, staging deployment, k6 load testing, and live payment/notification providers are `BLOCKED` due to missing local tools (`adb`, `emulator`, `docker`, `k6`, `eas`) and missing external credentials.

## 2. Feature-Wise Completion Matrix

| Area                                           | Status                 | Evidence & Key Gaps                                                                                                                                                                                                               |
| ---------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer authentication & sessions             | **COMPLETE**           | Register/login, bcrypt, 10m JWT + 30d hashed refresh rotation, reuse revocation, HttpOnly cookies, SecureStore, Web Locks, device list/revocation.                                                                                |
| Product catalog & search (Web/API)             | **PARTIALLY COMPLETE** | Categories, search, sorting (`featured`, `price_asc`, `price_desc`, `newest`, `name`), `inStock` filter work. Missing: product variants, Web live suggestions UI, brand filter UI.                                                |
| Wishlist (Web/Mobile/API)                      | **COMPLETE**           | `WishlistItem` model, `GET/POST/DELETE /v1/wishlist`, Web `/wishlist` & button, Mobile `/wishlist` & button.                                                                                                                      |
| Cart, checkout & idempotency                   | **COMPLETE**           | Persistent cart, stock checks, integer paise totals, `Idempotency-Key` + SHA-256 fingerprint, Web `localStorage` & Mobile `SecureStore` retry keys, coupon application, free delivery threshold.                                  |
| Orders, cancellation & reorder                 | **COMPLETE**           | Order history/tracking, event timeline, eligible unpaid cancellation with restock, reorder-to-cart.                                                                                                                               |
| Payments (COD / Pay at Store / UPI / Razorpay) | **PARTIALLY COMPLETE** | COD, Pay at Store, and QR-gated Manual UPI work. Razorpay has backend order/webhook endpoints (`503` without keys) and signature unit test, but **no Web/Mobile checkout UI** and no live credentials.                            |
| Notifications                                  | **PARTIALLY COMPLETE** | Durable `NotificationOutbox` + in-app notifications work in Web/Mobile/API. External SMTP/Expo Push/WhatsApp have **no dispatch worker** and are `BLOCKED` on credentials.                                                        |
| Admin Products, Categories & Import            | **PARTIALLY COMPLETE** | Product/category CRUD & `POST /v1/admin/products/import` exist in API. Missing: **Admin CSV import UI**, **image upload to object storage** (URL text only), and **product variants**.                                            |
| Admin Inventory, Suppliers & Purchases         | **COMPLETE**           | Low-stock alerts, transactional adjustments, movement history, recorded-cost valuation, supplier CRUD/activation/payments/balances, PO multi-line/edit/cancel, partial/final receiving, damaged stock, purchase returns.          |
| Admin POS & Refunds                            | **PARTIALLY COMPLETE** | POS search, Cash/UPI, shifts & cash reconciliation, receipts, and `POST /v1/admin/orders/:id/refund` exist in API. Missing: **Refund button/form in Admin `/orders` UI**.                                                         |
| Admin CRM, Coupons, Staff & Reports            | **PARTIALLY COMPLETE** | Customer segmentation, loyalty ledger, support tickets, coupons, staff CRUD, audit logs, and CSV reports exist. Missing: **consent-based marketing campaigns** (`marketingOptIn` has no UI/API), **date-range UI on `/reports`**. |
| Android Mobile Application                     | **BLOCKED**            | TypeScript, ESLint, retry unit tests, and Expo Android JS bundle pass, but **runtime device/emulator testing is BLOCKED** (`adb`/emulator absent). Missing Mobile Manual UPI, Razorpay, and push token registration.              |
| Staging, Load Testing & Backups                | **PARTIALLY COMPLETE** | `Dockerfile`, `docker-compose.staging.yml`, `loadtests/pk-groceries-k6.js`, and `backup-db.sh`/`restore-db.sh` (previously drill-verified) exist; staging deployment & k6 execution are **BLOCKED** (`docker`/`k6` absent).       |

## 3. Critical Bugs and Blockers

1. **Missing `DATABASE_URL` & `JWT_SECRET` in local `.env`**: Breaks `prisma validate`, `prisma migrate status`, `pnpm test` (integration), and `pnpm test:e2e`.
2. **Prettier check failure on `apps/mobile/app.json`**: Uncommitted `eas init` formatting fails `pnpm format:check`.
3. **Missing Admin UI for Refunds & Bulk CSV Import**: Backend endpoints (`POST /v1/admin/orders/:id/refund`, `POST /v1/admin/products/import`) are unreachable from the Admin UI.
4. **Missing Notification Worker**: `EMAIL` rows stay `PENDING` even when `SMTP_*` is configured because no worker/cron drains `NotificationOutbox`.
5. **No Owner Store Data**: 52 seeded demo products have `isDemo=true` and `stockQty=0`; delivery is disabled by default.

## 4. External Credentials & Business Information Required

- **Hosting & Edge**: Production `DATABASE_URL`, `JWT_SECRET` (32+ chars), `CORS_ORIGINS` (HTTPS), `TRUSTED_HOSTS`, `TRUSTED_PROXY_CIDRS`, DNS/TLS.
- **Payments**: `UPI_QR_IMAGE_URL`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- **Notifications**: `SMTP_HOST`/`PORT`/`USER`/`PASS`/`FROM`, `EXPO_ACCESS_TOKEN`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.
- **Owner Business Data**: Real product catalogue/SKUs/prices/opening stock, serviceable pincodes, delivery charge, minimum order, free delivery threshold, and verified product images.

## 5. Recommended Implementation Order & Exact Next Task

1. **Immediate Fix**: Restore `DATABASE_URL` and `JWT_SECRET` in local `.env` and format `apps/mobile/app.json` (plus decide whether to commit `eas.json` projectId).
2. **Admin UI Parity**: Wire the Refund modal/button in `apps/admin/app/orders/page.tsx`, CSV import uploader in `apps/admin/app/products/page.tsx`, and `freeDeliveryAbovePaise`/`estimatedDeliveryText` in `apps/admin/app/settings/page.tsx`.
3. **Android Runtime QA**: Run on an Android emulator or physical device using `docs/ANDROID_QA_PROCEDURE.md`.
4. **Payment & Notification Completion**: Add Razorpay checkout UI (Web/Mobile) and a `NotificationOutbox` worker for SMTP/Expo Push.
5. **Owner Data & Staging Verification**: Import owner catalogue, configure delivery zones, run staging `docker-compose.staging.yml` + `k6` load tests.

**Exact next development task:** Restore `DATABASE_URL` in `.env` and add the missing Admin UI controls (Order Refund form in `/orders`, CSV Import in `/products`, and Free Delivery Threshold in `/settings`) so all existing backend endpoints are operable from the dashboard.
