# PK Groceries Development Status

Updated: 2026-12-06

This is the working implementation roadmap. A phase is marked complete only when its acceptance evidence exists. This repository is an active foundation, **not a production-ready grocery platform**.

## Phase 0 — Repository and delivery workflow

- [x] Read `README.md` and `docs/PROJECT_BRIEF.md`.
- [x] Confirm the existing GitHub `main` branch and origin.
- [x] Establish the implementation checkpoint and acceptance criteria in this file.
- [x] Commit and push the application foundation to `main` (`dcf8521`).

**Acceptance criteria:** the changes are committed, the push is verified against `origin/main`, and the working tree is clean.

## Phase 1 — Monorepo, shared configuration, and local infrastructure

- [x] Create pnpm workspaces and a Turborepo task graph.
- [x] Add strict TypeScript configuration, ESLint, Prettier, and package scripts.
- [x] Add `.env.example`, `.gitignore`, and PostgreSQL 16 Docker Compose service.
- [x] Add `apps/web`, `apps/admin`, `apps/mobile`, `apps/api`, and `packages/database`, `packages/shared`, `packages/config`.
- [x] Add PK Groceries branding, responsive web/admin styles, Expo Router tabs, and app configuration.

**Acceptance evidence:** dependency install completed with the committed lockfile; root lint/typecheck/test/build scripts ran; web, admin, API, and Android bundles built. Docker is unavailable in this environment, so the Compose service could not be started or parsed with the Docker CLI.

## Phase 2 — Database and shared contracts

- [x] Add Prisma models for users, saved addresses, category trees, products, inventory movements, carts, orders, order lines, and order events.
- [x] Add initial PostgreSQL migration and cash-at-POS enum migration.
- [x] Add repeatable seed for 12 demo categories and 52 demo products; every seeded item is `isDemo=true` and starts with zero stock.
- [x] Add Zod schemas/types for auth, address, catalog, cart, customer orders, and POS sales.
- [x] Add database readiness check and API liveness endpoint.

**Acceptance evidence:** `prisma validate` passed; both migrations applied to a new local PostgreSQL 16 database; seed output confirmed 12 categories/52 zero-stock demo products. Demo products are rejected by checkout and POS until staff explicitly verify their data and remove the demo flag.

## Phase 3 — API foundation and security

- [x] Add NestJS API prefix/versioning, input validation, rate limiting, Helmet headers, CORS configuration, health endpoints, and structured HTTP errors.
- [x] Add customer registration/login with bcrypt hashing and short-lived signed bearer tokens.
- [x] Add JWT authentication and staff/admin role guards.
- [x] Add catalog search/category filtering and staff product/category create/update APIs.
- [x] Add authenticated saved-address endpoints.
- [x] Require a configured `JWT_SECRET` in production.

**Acceptance evidence:** API production compilation passed; local HTTP smoke verified login, invalid input rejection, password hashes excluded from responses, admin login, 401 for invalid tokens, and 403 for customer access to admin routes.

**Remaining:** refresh/session revocation, email/mobile verification, password reset, stronger cookie-based browser session handling, and full API integration tests.

## Phase 4 — Inventory, cart, checkout, orders, and POS

- [x] Add persistent cart read/add/remove endpoints with stock checks.
- [x] Recalculate customer order totals from database prices in integer paise.
- [x] Deduct stock with conditional transactional updates; write stock movements.
- [x] Gate delivery orders on explicit enabled/serviceable pincode/delivery charge configuration; gate manual UPI on an actual QR configuration.
- [x] Keep COD, Pay at Store, and manual UPI orders pending until an authorized staff member records payment review.
- [x] Add staff order status transitions; restore stock transactionally for eligible unpaid cancellations.
- [x] Add staff inventory adjustments and low-stock API using configured per-product thresholds.
- [x] Add physical-shop cash POS sales using the same product inventory; demo listings and overselling are rejected.
- [x] Add paid sales reporting separated by `ONLINE` and `POS` channel.

**Acceptance evidence:** local API smoke exercised checkout pricing, delivery charges and pincode checks, UPI credential gate, order transitions, payment verification, cancellation restock, POS cash sale, customer role denial, demo-data sale denial, oversell rejection, and channel reporting. No payment gateway is configured; the POS records a sale only after an authorized staff member explicitly submits a cash sale.

**Remaining:** concurrent stress tests, customer-side cancellation/reorder rules, POS refunds/voids, invoices/receipts, payment evidence upload, service-area management from the dashboard, discounts/coupons, and complete audit history.

## Phase 5 — Customer website

- [x] Add home, category list, search, product detail, sign-in, registration, account, cart, checkout, contact, and about pages.
- [x] Connect catalog, auth, cart, addresses, checkout, and order tracking/history to the API.
- [x] Show explicit demo/unavailable states and API failures; no fabricated successful payment or sales results.
- [x] Disable delivery checkout until delivery settings exist; disable UPI until an actual QR is configured.

**Acceptance evidence:** Next.js production build passed and API-backed catalog/cart/order journeys passed over HTTP.

**Remaining:** browser end-to-end tests, wishlist, richer filtering/sorting/variants/offers, customer profile/address management pages, coupons, email/push notifications, verified grocery imagery, and accessibility/SEO audits.

## Phase 6 — Admin dashboard and store operations

- [x] Add authorized admin sign-in and database-backed overview.
- [x] Add product editing/creation, category endpoints, initial stock movements, and explicit conversion from demo data to verified store listing.
- [x] Add transactional inventory adjustments and low-stock view.
- [x] Add staff order queue, payment review, order state transitions, POS sale entry, and online/POS paid sales report.

**Acceptance evidence:** Next.js production build passed; role checks and POS/payment/inventory APIs passed local smoke tests.

**Remaining:** category-management UI, delivery/currency settings UI, staff user/role management, banners, promotions, coupons, refunds, reports date-range UI, product-change audit log, invoice/receipt printing, and full operational tests.

## Phase 7 — Android application

- [x] Add Expo Router tabs for home/catalog, categories, cart, and account.
- [x] Add API-backed catalog/cart, customer sign-in/registration, secure token storage, Pay-at-Store pickup checkout, and order history/tracking routes.
- [x] Add the PK Groceries deep-link scheme and SecureStore config plugin.

**Acceptance evidence:** Android JS bundle exported successfully with Expo; TypeScript checks passed.

**Remaining:** run on emulator/physical device, delivery addresses/checkout, product search/detail screens, saved addresses, notifications/push setup, performance and device-layout checks.

## Phase 8 — Verification and release readiness

- [x] Add unit tests for shared Zod schemas and server-side pricing (7 tests total).
- [x] Run `pnpm install`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm format:check`, Prisma validation/migrations/seed, and `pnpm build`.
- [x] Exercise the main API/customer/admin/POS flows against local PostgreSQL; remove temporary smoke-test data afterward.
- [ ] Add repeatable API integration, browser E2E, mobile, and concurrency tests.
- [ ] Add deployment/backup/restore and production-secret validation procedures.
- [ ] Run the Compose/Postgres path on a machine with Docker available.

**Current verification:** lint, typecheck, unit tests, format check, migration/seed, and all production builds passed. API HTTP smoke tests passed. Docker-based startup and browser/device E2E have not been tested.

## Phase 9 — Admin category management and delivery settings

- [x] Add category create/edit/activate/deactivate controls to the existing product operations screen.
- [x] Keep product-to-category assignment in the existing product editor and reject assignment to inactive categories.
- [x] Hide customer products in inactive categories and exclude demo records from stock alerts.
- [x] Add an additive Prisma `StoreSettings` model/migration for pincode service areas, delivery charges, delivery minimum, pickup and delivery controls.
- [x] Add admin-only settings API and dashboard screen; delivery stays disabled by default and online UPI still requires a real QR URL.
- [x] Enforce enabled pickup/delivery, configured pincode, minimum order, and charge on the API checkout path.

**Acceptance evidence:** the new migration was applied without resetting the existing database. API integration checks invalid delivery configuration, persists a test configuration, rejects a nonserviceable address, and restores/removes the test settings record. Chromium UI checks the settings screen; category activation and product assignment are exercised end to end.

**Remaining:** enter service areas/charges only after the store supplies approved values; add settings audit history and multi-role review.

## Phase 10 — Customer account, addresses, and orders

- [x] Add saved address create/edit/default/remove controls and an account address page.
- [x] Prevent removing addresses referenced by active orders and choose a replacement default when needed.
- [x] Add API order cancellation for eligible unpaid `PENDING`/`CONFIRMED` orders with conditional status updates and stock restoration.
- [x] Add reorder-to-cart while skipping unavailable, inactive, or demo listings.
- [x] Show cancellation/reorder actions only when eligible and display order event history/status.
- [x] Add cart quantity update/remove API and customer web/mobile controls with stock validation.

**Acceptance evidence:** PostgreSQL API integration covers address update, nonserviceable delivery rejection, pickup order pricing/stock deduction, eligible cancellation/restock, and reorder. Browser journey registers, browses, carts, places a pickup order, and tracks status.

**Remaining:** customer profile editing, cancellation/refund policy for paid orders, and notifications.

## Phase 11 — Android browsing and checkout validation

- [x] Add product-name search and category-based product listing in Expo Router.
- [x] Add API-backed product detail routes and product-to-cart actions.
- [x] Add category navigation and cart quantity controls.
- [x] Block demo/unavailable products in app purchase actions and block checkout for stale/invalid cart lines.

**Acceptance evidence:** `pnpm typecheck` passed and Expo Android JS bundle export passed.

**Remaining:** run on a physical Android device/emulator, delivery address UX, larger-device/accessibility checks, and complete native account/order management.

## Phase 12 — Repeatable integration and browser tests

- [x] Add API integration test that launches the compiled Nest API against local PostgreSQL, exercises registration/login/authorization, categories/products, inventory-backed cart, address validation, pickup checkout, cancellation/restock, reorder, and delivery settings; cleans unique records and restores settings.
- [x] Add Playwright Chromium journey for admin login, category create/activate/deactivate, product assignment/creation, inventory adjustment, customer registration, browsing, cart, pickup checkout, order processing, and POS cash sale; clean test records/settings.
- [x] Add browser test configuration, Chromium dependency, test output ignores, and npm scripts.

**Acceptance evidence:** final Playwright Chromium run passed one full browser journey. `pnpm test` passed 5 shared schema tests, 3 pricing tests, and 1 API integration journey (9 tests total). No fake payment verification is used by the tests; the pickup order remains pending.

**Remaining:** separate API integration scenarios by module, concurrency/oversell stress tests, browser tests for login/address/cancellation/reorder flows, and CI database/browser setup.

## Phase 13 — Security review and final verification

- [x] Re-check the database user’s active state and current role on every authenticated API request, so expired-role or disabled-user tokens stop working.
- [x] Clear expired customer/mobile tokens and preserve the existing one-hour JWT expiry.
- [x] Require production JWT secrets to be at least 32 characters; keep unknown Zod fields rejected and validate new delivery/cart/address inputs.
- [x] Make order/payment state writes conditional to avoid duplicate stock restores or duplicate payment review under concurrent requests.
- [x] Keep demo products out of cart/order/POS, visibly label them, and block their UI actions.
- [x] Run workspace typecheck, lint, API/shared tests, format check, web/admin/API/Android production builds, and Playwright Chromium.

**At the Phase 13 checkpoint, remaining:** browser session hardening, refresh/revocation, dependency/security scanning, and production proxy/rate-limit review. The browser-cookie portion was completed in Phase 14 and persistent session management is recorded in Phase 15 below.

## Historical checkpoint before Phases 14–16 (superseded)

- Phase 14 began at clean `main` SHA `03f7044167cc8493767311113d226194fbeb7a86`. Phase 15 verified the requested baseline was clean `main` at `92d4fc6cd4568f75c5c098e099043f372ab2aac7`, equal to `origin/main`.
- Current database received only the additive `StoreSettings` migration. API/browser integration fixtures remove their unique test records and restore the prior settings row.
- Verification: `pnpm typecheck`, `pnpm lint` plus standalone E2E lint, `pnpm test` (9 total passing), `pnpm format:check`, `pnpm build`, and Playwright Chromium (1 passing journey) passed. Prisma migration/client generation passed. Builds log caught API fetch errors while prerendering without a running API; production builds still completed successfully.
- Docker Compose could not be tested because Docker is unavailable. Android was exported as a bundle but not installed or exercised on a device/emulator.
- No actual store catalogue, products, prices, stock, delivery charges/pincodes, UPI QR, payment gateway, SMS/email/push provider, or deployment credentials are present. Delivery remains disabled unless an admin supplies and enables actual settings.
- Known product gaps: browser sessions do not yet support refresh-token rotation or server-side revocation; customer profile editing is incomplete; native app has no delivery-address checkout; no real delivery checkout/UPI flow has been tested; no production backups/deployment, dependency/security scan, accessibility pass, notification provider, or concurrency stress tests.
- Next implementation priority: implement revocable browser sessions and customer profile editing, then native address/delivery checkout with verified store settings.
- Resume with: `pnpm install && pnpm typecheck && pnpm lint && pnpm test && pnpm format:check && pnpm build && pnpm exec playwright test`.

## Phase 14 — Browser session security

- [x] Customer and admin browser login/registration can request an HttpOnly `pk_session` cookie; browser responses omit bearer tokens. Expo continues to receive bearer tokens for secure native storage.
- [x] Cookie sessions use `HttpOnly`, `SameSite=Lax`, `/api` path, one-hour max age, and `Secure` in production.
- [x] API auth guard accepts the browser cookie and checks the current user’s active state and role from the database. Cookie-authenticated state-changing requests require an exact configured Origin match; bearer-authenticated native/API requests retain their existing behavior.
- [x] Add `/v1/auth/me` for session restoration and `/v1/auth/logout` to clear the browser cookie; move web/admin authenticated calls and UI session checks away from `sessionStorage` bearer credentials.
- [x] Extend API integration and Chromium journey checks for HttpOnly cookie attributes, absence of browser bearer tokens, cookie-authenticated identity, CSRF Origin rejection, and cookie clearing.

**Verification for this phase:** `pnpm typecheck`, `pnpm lint`, `pnpm test` (9 total: 5 shared schema, 3 pricing, 1 API integration), `pnpm format:check`, `pnpm build`, and `pnpm exec playwright test` (1 Chromium journey) passed. Production builds include Expo Android JS export; no physical device was tested. The build emitted existing Next.js plugin warnings and expected API connection-refused logs while statically rendering pages without an API server; builds completed successfully.

**At the Phase 14 checkpoint, remaining:** logout cleared cookies but did not revoke copied JWTs; Phase 15 below replaces that stateless behavior with persistent revocable sessions and 10-minute access tokens.

- Latest verified implementation commit SHA: `6335fe6933dd007d3361065904c0ae500bacbbfd`. A following status-only commit records this verified code SHA; the final Git HEAD is reported separately after pushing.

## Phase 15 — Persistent sessions, account management, and mobile delivery

- [x] Add additive Prisma `AuthSession` and `SessionRefreshToken` tables with per-device UUID session IDs, refresh-token families, expiry/revocation timestamps, user-agent/IP metadata, and lookup indexes. Refresh-token values are never stored; only SHA-256 hashes are persisted.
- [x] Issue 10-minute access JWTs linked to session IDs and 30-day refresh tokens for browser and Expo login/registration.
- [x] Rotate refresh tokens on use. Browser clients coordinate refresh across tabs with Web Locks and web/native clients single-flight locally. Database serialization conflicts return `409`; replay of any consumed token revokes its family. The auth guard checks the session, expiry, user active state, and current role on each protected request.
- [x] Add browser refresh/access HttpOnly cookies with `/api/v1/auth` and `/api` paths respectively; preserve secure production and SameSite settings; require configured Origin for cookie refresh and all cookie-authenticated writes. Expo stores both tokens in SecureStore and refreshes bearer sessions through a single-flight client path.
- [x] Add current-session logout, logout-all, safe session/device listing, individual device revocation, safe profile updates, current-password checks for contact changes, and password changes that revoke other devices.
- [x] Add Android saved-address create/list/default/delete and profile/session/password controls. Checkout now supports configured pickup or delivery, address selection, pincode/serviceability/minimum/charge display, and server-validated order creation. Delivery remains unavailable until configured in store settings.
- [x] Add normalized API exception responses (`code`, `message`, `requestId`) and `X-Request-Id`; map checkout/POS serialization conflicts to `409`.
- [x] Expand API and browser coverage for bearer and cookie sessions, hashed refresh persistence, token rotation, malformed/expired/reused token rejection, concurrent refresh, session revocation, cookie CSRF/origin checks, profile/contact/password updates, addresses, configured delivery charges, duplicate concurrent checkout and browser account/device/address flows.
- [x] Document session contracts, endpoints, token lifetimes, migration command, environment variables, and known limitations in README and this status file.

**Migration:** created and applied locally without data reset: `packages/database/prisma/migrations/20261205160152_add_auth_sessions/migration.sql`. It adds `AuthSession`, `SessionRefreshToken`, their indexes, and cascading relations. No existing migration was modified.

**Verification:** `pnpm typecheck`, `pnpm lint`, `pnpm test` (9 tests: 5 shared schemas, 3 pricing, 1 expanded API integration journey), `pnpm format:check`, `pnpm exec dotenv run -f .env -- pnpm --filter @pk-groceries/database exec prisma validate`, `pnpm build` (web, admin, API, Expo Android JS bundle), and `pnpm exec playwright test` (1 Chromium customer/admin journey) passed. Playwright covers browser token refresh, account editing, device listing, saved-address creation, shopping, pickup checkout, order processing, and POS. The API integration also checks delivery pricing, expiry, reuse revocation, contact/password changes, and concurrent checkout inventory consistency.

**Remaining / manual verification:** Android was bundled, not installed on an emulator or physical device. HTTPS cookie behavior, native SecureStore refresh, real 30-day expiry, production multi-instance refresh concurrency, and owner-configured delivery were not manually exercised. If a refresh is replayed, the family is revoked and the user must sign in again. Expired refresh-token history currently needs a retention/cleanup job. No contact verification provider, deployment secret configuration, payment provider, measured load test, backup/restore drill, or production proxy review has been completed. This work is not a production-readiness certification.

**Next priority:** add retention cleanup and production proxy/security configuration validation for sessions, then test refresh and delivery flows on an Android emulator/device using owner-confirmed delivery settings.

- Latest verified implementation commit SHA: `4a63890cf61ad4ae0be695ae378eba386e8013a3`. This follow-up tightens refresh-token reuse handling and coordinates browser refresh across tabs. The following status-only commit records this final code SHA; final Git HEAD is reported separately after push.

## Phase 16 — Durable checkout and POS idempotency

- [x] Add nullable order idempotency scope, key, and SHA-256 request fingerprint fields with a unique scope/key index. Existing order rows remain valid and no data reset or prior migration edit was needed.
- [x] Require a valid `Idempotency-Key` on customer order creation and admin POS sales. Scope by authenticated customer or staff ID; return the original order for a same-payload replay and `409 Conflict` for a changed payload.
- [x] Recover concurrent duplicate submissions after a unique-index or serializable transaction conflict by loading and returning the winning order. Inventory/order writes stay atomic in the existing serializable transaction.
- [x] Send stable retry keys from website checkout, Expo checkout, and the admin POS while the same request remains active; lock POS quantity controls during sale submission and generate a new key for a changed cart.
- [x] Extend API integration coverage for a missing key, sequential checkout replay, changed-payload rejection, simultaneous duplicate checkout, POS replay, changed POS payload, and single stock deduction.
- [x] Document request headers, replay behavior, scope, migration, and local migration/client-generation commands in README.

**Migration:** added and applied locally without resetting database records: `packages/database/prisma/migrations/20261206100000_add_order_idempotency/migration.sql`. It adds three nullable columns and a unique index to `Order`; nullable fields leave existing orders unaffected.

**Verification:** `pnpm typecheck`, `pnpm lint`, `pnpm test` (9 assertions across 5 shared-schema, 3 pricing, and 1 API integration test), `pnpm format:check`, Prisma validation and migration status, `pnpm build` (web, admin, API, Expo Android JS export), and `pnpm exec playwright test` (1 Chromium customer/admin/POS journey) passed. The integration journey covers missing keys, exact replay, payload mismatch, simultaneous duplicate checkout, and POS replay with one stock decrement. The initial concurrency expectation was updated to account for both same-key callers receiving the same successful order. Builds emitted existing Next.js ESLint-plugin warnings, expected API connection-refused messages during static rendering without a development API, and Expo's `NO_COLOR` warning; all builds completed successfully.

**Limitations:** the test is API-level against local PostgreSQL; no hardware/browser offline retry or mobile runtime test is covered here. Client retry keys live for the current screen instance. A reload after an ambiguous network outcome can generate a new key, so durable cross-restart retry identity remains future work.

**Manual checks not run:** Expo was bundled but not installed on a physical Android device or emulator. No production database migration, deployed browser, offline-network, or staff hardware test was run.

- Latest verified implementation commit SHA: `0d19c97897418310584002885f52fa2a50752449`. The following status-only commit records this SHA; the final pushed Git HEAD is reported separately.

**Next priority after this phase:** add production-safe retention for expired auth-token history and configuration checks for trusted proxy/CORS/session-cookie settings; then Android emulator/device validation. Payment adapters, confirmed store catalogue and delivery data, notification providers, backups/restore, and measured load tests remain unimplemented.

## Phase 17 — Production edge security, token retention, and durable checkout retries

- [x] Add production environment validation for JWT/database configuration, exact HTTPS CORS origins, trusted hostnames, trusted proxy CIDRs, HTTPS enforcement, and compatible cookie settings. Express trusts only explicitly configured proxy CIDRs; forwarded host headers cannot override validated Host.
- [x] Validate Host, CORS preflight, browser Origin and HTTPS behavior; centralize HttpOnly, Secure-in-production, SameSite, domain, path, and max-age cookie configuration.
- [x] Add bounded cleanup for refresh-token hashes that expired more than 90 days ago, only when their session is revoked or expired. AuthSession rows remain as audit history; active sessions and recent expired tokens are retained.
- [x] Fix checkout replay recovery when a concurrent same-key transaction commits before the retry reads the cart. POS replay recovery handles transaction rejection too.
- [x] Persist opaque checkout retry keys in web localStorage and Android SecureStore, bound to a canonical payload digest. Only the digest and random key are stored; an unchanged payload reuses it after reload, changed cart/address/fulfillment creates a new one, and success clears it.
- [x] Add focused security-config and web/mobile retry-helper tests, plus API integration coverage for production config, proxy/forwarded headers, CORS, Origin, cookies, retention, duplicate checkout/POS and stock consistency.
- [x] Add `docs/FEATURE_MATRIX.md`, based on direct review of source, schemas, routes, app screens, scripts, and tests.

**Migration:** no schema changes were required in this phase. The existing `20261206100000_add_order_idempotency` migration was present and applied; Prisma reported the database schema up to date. Earlier migrations were preserved.

**Verification:** workspace typecheck and lint passed; `pnpm test` passed (16 tests: 5 shared schemas, 3 pricing, 3 security configuration, 2 web retry helper, 2 Android retry helper, and the database-backed API integration journey with additional security assertions). `pnpm format:check`, Prisma validation, Prisma migration status (6 migrations, database up to date), and production builds passed for web, admin, API, and Expo Android bundle. Playwright Chromium passed the customer/admin journey. Production edge tests use a local API process with production settings and a synthetic trusted loopback proxy; they do not certify a deployed proxy. Android tests exercise the retry helper and bundle, not a device/runtime. Existing Next.js plugin warnings, transient API connection-refused logs during static rendering, and Expo warnings remain.

**Remaining:** supplier and purchase receiving was started in Phase 18; CRM, refunds/returns, coupons/promotions, notifications, deployment, backup/restore, external monitoring, measured load tests, Android device testing, real payment provider, production migration rehearsal, and owner-supplied verified catalogue/delivery/payment data remain. Production rate limiting remains process-local. See [docs/FEATURE_MATRIX.md](docs/FEATURE_MATRIX.md) for the verified module-by-module status.

**Next precise checkpoint:** complete the supplier/purchase slice with editing and deactivation, multiple-line purchase entry, purchase cancellation, and reporting. Never fabricate supplier, product cost, quantity, or payment records.

## Phase 18 — Supplier and purchase receiving (initial vertical slice)

- [x] Add additive Supplier, PurchaseOrder, PurchaseOrderLine, PurchaseReceipt, and PurchaseReceiptLine tables and a purchase-order lifecycle enum. No existing records or migrations were reset or edited.
- [x] Add staff/admin supplier create/list, purchase-order create/list, and receipt endpoints with strict Zod validation, bounded reads, verified-product restrictions, purchase-line ownership checks, over-receipt prevention, and unit cost captured from staff input.
- [x] Record purchase receipt, received quantity, last observed cost, accepted stock increments, and positive StockMovement rows atomically in a serializable transaction. Damaged units count as delivered but do not enter sellable inventory.
- [x] Add globally unique receipt idempotency with a request fingerprint including purchase-order identity; concurrent replay returns the committed receipt without double-counting stock. Changed payloads and over-receipts are rejected.
- [x] Add an admin supplier/purchase workflow and API plus Playwright coverage for supplier creation, purchase creation, damaged/partial receiving, and stock result.

**Migration:** `20261206061844_add_supplier_purchase_receiving` was created and applied locally via Prisma migrate without resetting the database. Prisma validation passes and migration status reports all 6 migrations applied. Existing products and stock were left intact.

**Verification:** API integration covers concurrent same-key receipt replay, received and damaged quantities, entered unit cost, one stock increment, and over-receipt rejection. Playwright exercises the admin workflow and checks final database stock. Workspace typecheck/lint/test/format/build and Prisma checks passed at the combined Phase 17/18 checkpoint; final results will be recorded after the last edits.

**Remaining:** supplier edit/deactivate, multiple lines in the admin order form, purchase cancellation, supplier invoices/payables/payment records, returns, cost valuation, and purchase reports remain open. No real supplier or cost data was invented.

**Next precise checkpoint:** add purchase-order editing/cancellation and supplier lifecycle controls with immutable receipt history. Broader priorities remain CRM, coupons, real payment integration, notifications, deployment/monitoring, backups, measured load tests, and Android hardware testing.

## Phase 19 — Supplier lifecycle, procurement finance, inventory valuation, POS shifts/refunds, CRM, coupons, and CI/backups

- [x] Complete supplier & purchase vertical slice: supplier detail/edit/activation (`GET/PATCH /v1/admin/suppliers/:id`), PO detail/edit/cancel (`GET/PATCH /v1/admin/purchases/:id`, `POST /v1/admin/purchases/:id/cancel`), multi-line PO entry in admin `/purchases`, partial & complete receiving with retry-safe `Idempotency-Key`, damaged quantity exclusion, and stock movement history (`GET /v1/admin/inventory/movements`).
- [x] Add supplier payments, outstanding balance reports, and purchase returns (`SupplierPayment`, `PurchaseReturn`, `PurchaseReturnLine`, `GET /v1/admin/suppliers/reports`, `GET/POST /v1/admin/suppliers/:id/payments`, `POST /v1/admin/purchases/:id/returns`) with transactional stock deduction when returning sellable stock.
- [x] Add inventory valuation at recorded purchase cost (`GET /v1/admin/inventory/valuation`, never fabricating cost from sale price) and display it on `/inventory`.
- [x] Expand POS & refunds: fast POS product search (`GET /v1/admin/pos/products`), `CASH_AT_POS` / `UPI_MANUAL` support, shift open/close with cash reconciliation (`PosShift`, `POST /v1/admin/pos/shifts/open|close`, `GET /v1/admin/pos/shifts/current|shifts`), POS receipt endpoint (`GET /v1/admin/pos/sales/:id/receipt`), and transactional order/POS refunds with optional restock (`OrderRefund`, `POST /v1/admin/orders/:id/refund`).
- [x] Add CRM & Coupons: customer segmentation & order/spend summaries (`GET /v1/admin/crm/customers`, `GET /v1/admin/crm/customers/:id`), loyalty points ledger (`LoyaltyTransaction`, `POST /v1/admin/crm/customers/:id/loyalty`, `GET /v1/crm/loyalty`), support tickets (`SupportTicket`, `GET/PATCH /v1/admin/crm/tickets`, `GET/POST /v1/crm/tickets`), and coupons (`Coupon`, `GET/POST/PATCH /v1/admin/coupons`, `POST /v1/coupons/validate`), plus admin `/crm` and `/coupons` pages.
- [x] Add GitHub Actions CI workflow (`.github/workflows/ci.yml`) and PostgreSQL backup/restore scripts (`scripts/backup-db.sh`, `scripts/restore-db.sh`).
- [x] Verify Phase 3 security & retry edge cases: concurrent duplicate POS sale test added, frontend bundles checked for secret leakage (none found), and Playwright Chromium journey updated to test partial + final receiving with damaged quantity and supplier/PO flow.

**Migrations:** created and applied locally without data reset:

- `20261206082039_add_supplier_payments_and_returns`
- `20261206082159_add_pos_shifts_refunds_crm_coupons`
  All 8 Prisma migrations are applied and `prisma validate` passes.

**Known limitations & remaining work:**

- Android app was bundled with Expo (`expo export --platform android`), not installed or exercised on a physical Android device or emulator.
- No real payment gateway credentials, SMS/email/push notification provider credentials, or owner-supplied catalogue/delivery zones/UPI QR are configured.
- No staging load test (200–500 virtual users), external security scan, or production deployment/backup restore drill against a live host has been run yet.
- Customer-facing web/mobile UIs for wishlist, coupon entry at checkout, loyalty/support ticket screens, and staff user management remain open.

**Next recommended task:** test the Android app on an emulator/device, run a staging backup/restore drill and 200–500 VU load test, and wire owner-supplied catalogue, delivery zones, and payment/notification credentials.

## Phase 20 — Full-platform feature completion, payments/notifications architecture, and load testing

- [x] Customer Web (`apps/web`): added search sorting (`featured`, `price_asc`, `price_desc`, `newest`, `name`) & `inStock` filtering, `/wishlist` + product detail wishlist toggle, coupon code application & free-delivery threshold in checkout, and `/account/support` (loyalty points, in-app notifications, and support tickets).
- [x] Admin Dashboard (`apps/admin`): expanded `/dashboard` with date-range analytics, average order value, best-selling products, recent orders, and online-vs-POS breakdown; expanded `/reports` with product performance, refund reports, and CSV export; added `/staff` for staff account management, audit logs, and notification outbox monitoring.
- [x] Android (`apps/mobile`): added `/wishlist`, `/notifications` (loyalty balance, notifications, support tickets), and coupon & free-delivery checkout support.
- [x] Backend API (`apps/api`): added `WishlistController`, `NotificationsService` & `NotificationsController` (durable `NotificationOutbox`), `PaymentsController` (Razorpay order/webhook HMAC-SHA256 adapter that returns `503` when credentials are absent), catalog suggestions (`GET /v1/products/suggestions`), transactional `couponCode` checkout application, `AuditLog` & staff management, and CSV report exports.
- [x] Load Testing & Docs: added `loadtests/pk-groceries-k6.js` (50–500 VU staging script) and `docs/PRODUCTION_AND_LOAD_TESTING.md`.

**Migration:** `20261206083310_add_wishlist_payments_notifications_audit_settings` created and applied locally without resetting the database. All 9 Prisma migrations are applied.

**Verification:** `pnpm format:check`, `pnpm typecheck` (8/8), `pnpm lint` (6/6), `pnpm test` (shared, web, mobile, and API unit + integration tests including `payments.test.ts`), `pnpm build` (API, Web, Admin, and Expo Android JS bundle), and `pnpm test:e2e` (Playwright Chromium) all passed.

**Remaining:** Android emulator/physical device runtime testing, staging k6 execution (200–500 VUs), backup/restore drill against a staging DB, and owner-supplied catalogue, delivery zones, payment gateway, and notification credentials.

## Phase 21 — Final stabilization, backup/restore drill, catalogue import, and launch preparation

- [x] **Backup & restore drill**: discovered and fixed a `pg_dump`/`pg_restore` URI bug in `scripts/backup-db.sh` and `scripts/restore-db.sh` (`?schema=public` rejected by PostgreSQL CLI tools); executed a full backup (`85K` custom dump) and restore into an isolated temporary database (`pk_groceries_restore_drill`), verified 9 migrations and 53 products, and dropped the temporary database.
- [x] **Catalogue import readiness**: added `POST /v1/admin/products/import` with Zod validation, duplicate SKU detection (409), category slug checks, opening stock movements, and `AuditLog` entries, plus `docs/CATALOGUE_IMPORT_TEMPLATE.csv` (clearly marked DEMO).
- [x] **Android QA & wishlist**: added wishlist save button on `apps/mobile/app/products/[slug].tsx` and documented exact emulator/physical-device LAN QA steps in `docs/ANDROID_QA_PROCEDURE.md` (`adb`/emulator absent on this machine).
- [x] **Expanded Playwright E2E**: extended `e2e/grocery-journey.spec.ts` to cover customer wishlist, `/account/support` notifications & support ticket submission, and admin `/coupons`, `/crm` ticket resolution, `/reports`, and `/staff`.
- [x] **Deployment & security audit**: added `docs/DEPLOYMENT_CHECKLIST.md`; ran `pnpm audit --prod` (reported `multer < 2.1.0` transitive via `@nestjs/platform-express`; no file-upload routes are exposed); verified no secrets in frontend bundles.

**Verification:** `pnpm format:check`, `pnpm typecheck` (8/8), `pnpm lint` (6/6), `pnpm test` (17 tests across shared, web, mobile, and API unit + integration), `pnpm build` (API, Web, Admin, Expo Android bundle), and `pnpm test:e2e` (1/1 Chromium journey) all passed.

**Remaining launch blockers:** Android emulator/device runtime QA, staging k6 load test (`k6` not installed here), owner-supplied catalogue/delivery/UPI/payment/notification credentials, and production hosting/DNS setup.

## Phase 22 — Final launch blocker closure

- [x] **Security & dependency upgrade**: upgraded transitive `multer` from `2.0.2` to `2.5.0` via `pnpm-workspace.yaml` overrides (`@nestjs/platform-express@10.4.22`), verified no file-upload routes are exposed in `apps/api/src/`, and verified all API tests pass.
- [x] **Android EAS & QA workflow**: added `apps/mobile/eas.json` (`development` APK, `preview` internal APK, `production` AAB) and updated `docs/ANDROID_QA_PROCEDURE.md`. Runtime device/emulator testing remains pending because `adb`/emulator are not installed on this machine.
- [x] **Staging & production readiness**: added `apps/api/Dockerfile`, `docker-compose.staging.yml`, expanded `.env.example` with optional payment/notification provider variables, enhanced `loadtests/pk-groceries-k6.js` for 50–500 VU profiles across customer/admin/POS endpoints, and added `docs/BACKUP_AND_RECOVERY.md` and `docs/OWNER_DATA_ENTRY_GUIDE.md`.
- [x] **Import validation**: added integration test coverage for invalid price (`-10`), invalid image URL, and missing category slug on `POST /v1/admin/products/import`.

**Verification:** `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` (API, Web, Admin, Expo Android bundle), and `pnpm test:e2e` (Playwright Chromium) all passed.
