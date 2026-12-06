# Admin Dashboard — Missing UI Controls Implementation Report

**Date:** 2026-12-06  
**Branch:** `main`

## 1. Files Changed

- `apps/admin/app/orders/page.tsx` — Added partial/full order refund UI with 2-step confirmation, `restockItems` checkbox, remaining refundable calculation, loading/success/error states, and existing refund history display.
- `apps/admin/lib/csv-import.ts` — Added CSV parser, template generator (`PRODUCT_CSV_TEMPLATE`), and row-level validator (`parseProductImportCsv`).
- `apps/admin/lib/csv-import.test.ts` — Added 2 unit tests covering CSV validation, duplicate SKUs, bad prices, missing categories, invalid URLs, and missing headers.
- `apps/admin/app/products/page.tsx` — Added Bulk CSV Product Import UI with template download, `.csv` file validation, row-level preview/error list, and commit summary.
- `apps/admin/package.json` — Added `"test": "tsx --test lib/*.test.ts"` and expanded `"lint"` to `eslint app lib`.
- `apps/admin/app/settings/page.tsx` — Added `freeDeliveryAbovePaise` (Free delivery threshold in INR) and `estimatedDeliveryText` inputs.
- `apps/api/test/api.integration.test.ts` — Added integration assertion verifying `freeDeliveryAbovePaise` and `estimatedDeliveryText` persistence and `GET /v1/store/checkout-config`.

## 2. Backend Endpoints Used

- `POST /v1/admin/orders/:id/refund` (`apps/api/src/admin-orders.controller.ts`) — Existing endpoint used for partial/full refunds, stock restoration, `OrderRefund` creation, and `OrderEvent` logging.
- `POST /v1/admin/products/import` (`apps/api/src/admin.controller.ts`) — Existing endpoint used for atomic batch product import, opening `StockMovement`, and `AuditLog` recording.
- `GET /v1/store/settings`, `PATCH /v1/store/settings`, `GET /v1/store/checkout-config` (`apps/api/src/store.controller.ts`) — Existing endpoints used for `freeDeliveryAbovePaise` and `estimatedDeliveryText`.

## 3. Database Changes

- None. All required models and columns (`OrderRefund`, `Product`, `StoreSettings.freeDeliveryAbovePaise`, `StoreSettings.estimatedDeliveryText`) were already present in `packages/database/prisma/schema.prisma`.

## 4. Verification Results

- `pnpm format:check`: **PASSED**
- `pnpm typecheck`: **PASSED** (8/8 tasks)
- `pnpm lint`: **PASSED** (6/6 tasks)
- `pnpm test`: **PASSED** (`@pk-groceries/shared` 5/5, `@pk-groceries/web` 2/2, `@pk-groceries/mobile` 2/2, `@pk-groceries/admin` 2/2, `@pk-groceries/api` 8/8 including PostgreSQL integration)
- `pnpm --filter @pk-groceries/admin build`: **PASSED** (16/16 routes)
- `pnpm --filter @pk-groceries/api build`: **PASSED**

## 5. Remaining Blockers

- Playwright E2E was not re-run in this batch (requires `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` if running `pnpm test:e2e`).
- Changes are local and uncommitted, awaiting user review before committing/pushing.
