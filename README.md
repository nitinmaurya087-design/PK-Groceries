# PK Groceries

A pnpm/Turborepo monorepo for the PK Groceries customer website, store dashboard, Android app, API, and PostgreSQL database. The project serves the physical store in Musafirkhana, Amethi, Uttar Pradesh.

## Workspace

- `apps/web` — Next.js 15 customer website (`http://localhost:3000`)
- `apps/admin` — Next.js 15 store dashboard (`http://localhost:3001`)
- `apps/mobile` — Expo SDK 53 / React Native Android app
- `apps/api` — NestJS REST API (`http://localhost:4000/api`)
- `packages/database` — Prisma schema, migration, and seed
- `packages/shared` — shared Zod validation and TypeScript types
- `packages/config` — shared TypeScript configuration

## Local development

Requirements: Node.js 20.11+, pnpm 10+, PostgreSQL 16+ (or Docker Compose).

```sh
pnpm install
cp .env.example .env
# Start PostgreSQL using Docker if it is installed:
docker compose up -d postgres
# Apply schema and seed clearly marked demo records:
DATABASE_URL='postgresql://pk_groceries:local_dev_password@localhost:5432/pk_groceries?schema=public' pnpm --filter @pk-groceries/database db:migrate
DATABASE_URL='postgresql://pk_groceries:local_dev_password@localhost:5432/pk_groceries?schema=public' pnpm --filter @pk-groceries/database db:seed
pnpm build
pnpm dev
```

If using local PostgreSQL instead of Compose, set `DATABASE_URL` in `.env` to that database. `apps/api` loads the repository root `.env` in its development script. Next.js uses local defaults for API URLs; set `API_URL` or `NEXT_PUBLIC_API_URL` when the API runs at another address. On a physical Android device, set `EXPO_PUBLIC_API_URL` to the computer's LAN address rather than `localhost`.

To create the first admin account, set `ADMIN_EMAIL`, `ADMIN_PHONE`, and `ADMIN_PASSWORD` in `.env` (minimum 12 characters), then run the seed script once. The seed never creates an admin when these variables are absent. Re-running the seed keeps the existing admin password unchanged. Store credentials only in ignored local environment files or your deployment secret manager.

## Useful commands

```sh
pnpm dev                 # start all apps in development
pnpm build               # production builds for web/admin/mobile and API compilation
pnpm typecheck           # strict TypeScript checks across the workspace
pnpm lint                # ESLint checks
pnpm test                # unit and API integration tests
pnpm test:e2e            # production builds, then the Chromium customer/admin/POS browser journey
pnpm format               # format supported files
pnpm --filter @pk-groceries/database db:generate
pnpm --filter @pk-groceries/database db:migrate
pnpm --filter @pk-groceries/database db:seed
```

## API foundation

- `GET /api/health/live` — API liveness (does not require PostgreSQL)
- `GET /api/health/ready` — database readiness
- `GET /api/v1/categories` — active categories
- `GET /api/v1/products?q=&categoryId=&page=&pageSize=` — paged active catalogue
- `POST /api/v1/auth/register` and `POST /api/v1/auth/login` — customer auth
- `GET /api/v1/cart`, `POST /api/v1/cart/items`, `DELETE /api/v1/cart/items` — authenticated cart
- `GET/POST /api/v1/addresses` — authenticated saved addresses
- `GET/POST /api/v1/orders` — authenticated order history and checkout
- `PATCH/DELETE /api/v1/addresses/:id` and `POST /api/v1/addresses/:id/default` — address management
- `POST /api/v1/orders/:id/cancel` and `/reorder` — eligible cancellation and cart refill from order lines
- `GET /api/v1/store/checkout-config` — public pickup/delivery availability
- `GET/PATCH /api/v1/store/settings` — staff view and admin-only service areas, charges, minimums, and pickup control
- `GET /api/v1/admin/dashboard`, `/products`, `/categories` — staff/admin APIs
- `GET /api/v1/admin/inventory/low-stock`, `PATCH /api/v1/admin/inventory/:id` — staff/admin inventory APIs
- `GET /api/v1/admin/orders`, `PATCH /api/v1/admin/orders/:id/payment`, `PATCH /api/v1/admin/orders/:id/status` — staff order review and lifecycle
- `POST /api/v1/admin/pos/sales` — record a physical-store cash sale with shared inventory deduction
- `GET /api/v1/admin/reports/sales` — verified paid totals separated by online and POS channel

## Authentication and session contracts

- `POST /api/v1/auth/register` and `POST /api/v1/auth/login` issue a 10-minute access token and a 30-day refresh token. Browser requests (with `Origin` or `X-PK-Session: cookie`) receive `HttpOnly`, `SameSite=Lax` cookies instead of token values in JSON. The access cookie is `pk_session` scoped to `/api`; the refresh cookie is `pk_refresh` scoped to `/api/v1/auth`. Both are `Secure` when `NODE_ENV=production`.
- Expo clients receive `{ user, sessionId, accessToken, refreshToken, refreshExpiresAt }` and must keep both tokens in `expo-secure-store`. Refresh with `POST /api/v1/auth/refresh` and JSON `{ "refreshToken": "..." }`. Browser clients send that request with credentials and no token body.
- Every successful refresh consumes the prior token and returns a replacement. Only SHA-256 hashes of refresh tokens are stored in `SessionRefreshToken`. Any replay of a consumed token revokes the session family; its access tokens stop working on the next authenticated request. Browser clients coordinate refresh across tabs with the Web Locks API and each app single-flights local refresh calls. A database serialization conflict returns `409` without consuming the refresh token.
- `POST /api/v1/auth/logout` revokes the current device session and clears browser cookies. `GET /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/:id`, and `POST /api/v1/auth/logout-all` provide device/session management. `GET /api/v1/auth/me` returns safe account details. `PATCH /api/v1/auth/profile` updates name/email/phone; changing email or phone requires `currentPassword`. `PATCH /api/v1/auth/password` verifies the current password and revokes other sessions.
- Cookie-authenticated state-changing requests require an exact match to a configured `CORS_ORIGINS` value. Keep `CORS_ORIGINS` limited to trusted web origins. Native requests use bearer access tokens. Authenticated requests verify JWT expiry, session revocation/expiry, active user status, and the current database role.
- The additive migration `20261205160152_add_auth_sessions` adds `AuthSession` and hashed `SessionRefreshToken` tables and indexes. Apply existing migrations without resetting data using `pnpm exec dotenv run -f .env -- pnpm --filter @pk-groceries/database db:migrate`; validate with `pnpm exec dotenv run -f .env -- pnpm --filter @pk-groceries/database exec prisma validate`. To create future development migrations, use `pnpm --filter @pk-groceries/database db:dev --name <migration_name>` against a disposable/dev database.

## Checkout and POS retry safety

- Every `POST /api/v1/orders` and `POST /api/v1/admin/pos/sales` request must include an `Idempotency-Key` header with 16–128 letters, numbers, dots, underscores, tildes, or hyphens.
- Keys are scoped to the authenticated customer or staff account and endpoint. Repeating the same key and same validated request returns the original order response; reusing a key with a different request returns HTTP `409`. Concurrent duplicate submissions resolve to the same order and deduct inventory once.
- The API stores a SHA-256 request fingerprint and the key on the resulting order; it stores no payment credentials. Web/mobile checkout and the admin POS retain the key while retrying the same request. A changed request receives a new key.
- The additive migration `20261206100000_add_order_idempotency` adds nullable idempotency columns and a unique scope/key index to `Order`, preserving existing orders. Apply it and other pending migrations with `pnpm exec dotenv run -f .env -- pnpm --filter @pk-groceries/database db:migrate`, then regenerate the Prisma client with `pnpm --filter @pk-groceries/database db:generate`.

Environment variables relevant to sessions: `JWT_SECRET` (production must be at least 32 characters), `NODE_ENV`, `DATABASE_URL`, `CORS_ORIGINS`, and `NEXT_PUBLIC_API_URL` / `EXPO_PUBLIC_API_URL` for app API routing. Access lifetime (10 minutes) and refresh lifetime (30 days) are currently code constants. Do not commit `.env` or real secrets.

API exceptions use a stable `{ "code", "message", "requestId" }` JSON shape and `X-Request-Id` header. Unhandled server errors return a generic message while logging request ID, route, and server-side error details.

COD, Pay at Store, and manual UPI orders remain `PENDING` until staff verify payment; no payment provider is configured. Delivery is available only after an admin saves real service areas and charges; it remains disabled in the database by default.

Delivery service areas and charges live in the `StoreSettings` database row and can only be changed by an admin. Delivery is disabled by default. Do not enable it or enter charges/pincodes until the store supplies confirmed values. Manual UPI appears only with delivery enabled and a real `UPI_QR_IMAGE_URL`; no online gateway is configured.

`pnpm test` includes unit tests and API integration against the configured local PostgreSQL database. The API test starts an isolated process, uses unique records, and removes test data. `pnpm test:e2e` builds the monorepo and runs Playwright Chromium; it requires `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the ignored `.env`, plus a migrated PostgreSQL database. The browser journey creates and removes its test records.

## Demo data and actual store data

The seed creates 12 demo categories and 52 demo products. Product names, prices, descriptions, and stock are sample data; stock starts at zero. Demo listings are visibly marked on customer surfaces and must be reviewed/replaced before accepting orders. No actual catalogue, store photos, delivery zones, delivery charges, UPI QR, or payment credentials have been supplied.

## Current delivery state

See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) for phase acceptance evidence, known gaps, test outcomes, and the next priority. This implementation still needs mobile device testing, refresh-session expiry/reuse verification on a physical browser/device, production security and proxy review, automated retention cleanup for expired refresh-token history, payment/provider configuration, deployment/backup drills, and measured load/concurrency testing. It is not represented as production-ready.
