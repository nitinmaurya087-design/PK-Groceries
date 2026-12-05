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
pnpm test                # unit tests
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
- `GET /api/v1/admin/dashboard`, `/products`, `/categories` — staff/admin APIs
- `GET /api/v1/admin/inventory/low-stock`, `PATCH /api/v1/admin/inventory/:id` — staff/admin inventory APIs
- `GET /api/v1/admin/orders`, `PATCH /api/v1/admin/orders/:id/payment`, `PATCH /api/v1/admin/orders/:id/status` — staff order review and lifecycle
- `POST /api/v1/admin/pos/sales` — record a physical-store cash sale with shared inventory deduction
- `GET /api/v1/admin/reports/sales` — verified paid totals separated by online and POS channel

Authentication currently returns short-lived bearer tokens. Admin browser storage and refresh/logout behavior still need a production security pass. COD, Pay at Store, and manual UPI orders remain `PENDING` until staff verify payment; no payment provider is configured.

## Demo data and actual store data

The seed creates 12 demo categories and 52 demo products. Product names, prices, descriptions, and stock are sample data; stock starts at zero. Demo listings are visibly marked on customer surfaces and must be reviewed/replaced before accepting orders. No actual catalogue, store photos, delivery zones, delivery charges, UPI QR, or payment credentials have been supplied.

## Current delivery state

See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) for phase-by-phase acceptance criteria, verified work, known gaps, and the next resume command. This foundation is not production-ready. The implemented flows and verified checks are listed in [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md); remaining work includes delivery settings management, customer cancellation/reorder, product/category operations, discount and coupon flows, notification providers, fuller audit history, and repeatable browser/API/mobile/concurrency tests.
