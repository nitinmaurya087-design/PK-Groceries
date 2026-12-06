# End-to-End & Automated Test Report — PK Groceries

## Automated Test Suite Results (`pnpm test`)

All 23 automated tests across the monorepo passed after the final edit:

- **`@pk-groceries/shared`**: 5/5 passed (`src/*.test.ts`)
- **`@pk-groceries/web`**: 2/2 passed (`lib/*.test.ts`)
- **`@pk-groceries/mobile`**: 2/2 passed (`lib/*.test.ts`)
- **`@pk-groceries/admin`**: 2/2 passed (`lib/*.test.ts`)
- **`@pk-groceries/api`**: 12/12 passed (`src/*.test.ts` + `test/api.integration.test.ts` against local PostgreSQL 16 `pk_groceries`)
  - Unit tests (`notifications-worker.test.ts`, `order-pricing.test.ts`, `payments.test.ts`, `security-config.test.ts`, `storage.test.ts`)
  - Integration suite (`api.integration.test.ts`): Verified registration, admin authorization, categories, stock, cart, pickup order & cancellation, variant creation/order/cancel stock restoration, product image upload/fetch/delete, push token registration, and notification metrics.

## Playwright Browser E2E (`pnpm test:e2e`)

- **Not executed**: `e2e/grocery-journey.spec.ts` requires `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, which are intentionally omitted from the local `.env` file. Per project security constraints, `.env` was not modified and no credentials were invented.
