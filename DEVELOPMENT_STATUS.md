# PK Groceries Development Status

Updated: 2026-12-05

This is the working implementation roadmap. A phase is marked complete only when its acceptance evidence exists. This repository is an active foundation, **not a production-ready grocery platform**.

## Phase 0 — Repository and delivery workflow

- [x] Read `README.md` and `docs/PROJECT_BRIEF.md`.
- [x] Confirm the existing GitHub `main` branch and origin.
- [x] Establish the implementation checkpoint and acceptance criteria in this file.
- [ ] Commit and push this application foundation to `main`.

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

## Current checkpoint and next work

- Working branch: `main`; the repository currently has the prior documentation commit plus uncommitted application implementation.
- Local `.env` is ignored and points to a new local `pk_groceries` database. Delivery is disabled in local settings; the environment-specific admin bootstrap account is held in that ignored file.
- The repository contains demo data only, no actual store catalogue/images/prices/stock, and no actual delivery zones/charges, UPI QR, SMS/email/push providers, or payment gateway credentials.
- Next implementation focus: category and delivery-settings admin UI, customer account/address management and cancellation/reorder, browser/API integration test coverage, and remaining Android browse/checkout screens.
- Exact verification/resume command: `pnpm install && pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`.
- Start command after setup: `pnpm dev`.
