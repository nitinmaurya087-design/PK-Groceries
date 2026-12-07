# Environment & Git Reconciliation Report

**Date:** 2026-12-06  
**Repository:** `/Users/nitinmaurya/PK-Groceries` (`main` at `7b71b48`)

## 1. Environment Variables Required & Where Consumed

| Variable                                                                 | Required In                                    | Consumed By                                                                                                                                  |
| ------------------------------------------------------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                           | Always (DB/API/tests)                          | `packages/database/prisma/schema.prisma`, `apps/api/src/security-config.ts`, `apps/api/test/api.integration.test.ts`, `scripts/backup-db.sh` |
| `JWT_SECRET`                                                             | Production (32+ chars); dev has local fallback | `apps/api/src/app.module.ts`, `apps/api/src/security-config.ts`                                                                              |
| `NODE_ENV`, `CORS_ORIGINS`, `TRUSTED_HOSTS`, `TRUSTED_PROXY_CIDRS`       | Production edge security                       | `apps/api/src/security-config.ts`, `apps/api/src/main.ts`                                                                                    |
| `API_URL`, `NEXT_PUBLIC_API_URL`, `ADMIN_API_URL`, `EXPO_PUBLIC_API_URL` | Web, Admin, Mobile API routing                 | `apps/web`, `apps/admin`, `apps/mobile`                                                                                                      |
| `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_PASSWORD`                           | **Bootstrap/E2E only** (not runtime)           | `packages/database/prisma/seed.ts` (initial admin creation), `e2e/grocery-journey.spec.ts` (Admin login)                                     |

## 2. Variable Availability & Changes Made

- **`.gitignore` check:** `.env` and `.env.*` (except `!.env.example`) are ignored by Git.
- **`.env.staging.local` (preserved untouched):** Already contained `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL` (pointing to Docker `postgres:5432`), `JWT_SECRET`, `CORS_ORIGINS`, `TRUSTED_HOSTS`, `TRUSTED_PROXY_CIDRS`, and `NODE_ENV`.
- **`.env` (before reconciliation):** Contained only the 4 API URL keys (`API_URL`, `NEXT_PUBLIC_API_URL`, `ADMIN_API_URL`, `EXPO_PUBLIC_API_URL`).
- **`.env` (safe non-destructive append):** Preserved all 4 existing URL keys and appended local development `DATABASE_URL` (Homebrew PostgreSQL on `localhost:5432`), locally generated `JWT_SECRET` (`openssl rand -hex 32`), `NODE_ENV=development`, `CORS_ORIGINS`, and `TRUSTED_HOSTS`.
- **`ADMIN_*` check:** Verified that 3 `ADMIN` accounts already exist in the local `pk_groceries` database, so `ADMIN_*` is not required for local API/web/admin/mobile runtime. (Only needed if running `seed.ts` on a fresh DB or running `pnpm test:e2e`.)

## 3. Git Changes Preserved

- `apps/mobile/app.json`: Formatted cleanly via `prettier --write apps/mobile/app.json` while preserving all EAS configuration (`extra.eas.projectId`, `owner: "nit3iitr"`, plugins, Android package, and experiments).
- `docker-compose.staging.yml`: Preserved uncommitted `NODE_ENV: ${NODE_ENV:-production}` change untouched.

## 4. Validation Commands & Results

| Command                                                           | Result                                                              |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| `prisma validate` (with `.env`)                                   | **PASSED**                                                          |
| `prisma migrate status` (with `.env`)                             | **PASSED** (`9 migrations found`, `Database schema is up to date!`) |
| `pnpm format:check`                                               | **PASSED**                                                          |
| `pnpm typecheck`                                                  | **PASSED** (8/8 tasks)                                              |
| `pnpm lint`                                                       | **PASSED** (6/6 tasks)                                              |
| `pnpm --filter @pk-groceries/shared test`                         | **PASSED** (5/5 tests)                                              |
| `pnpm --filter @pk-groceries/web test`                            | **PASSED** (2/2 tests)                                              |
| `pnpm --filter @pk-groceries/mobile test`                         | **PASSED** (2/2 tests)                                              |
| `pnpm --filter @pk-groceries/api exec tsx --test 'src/*.test.ts'` | **PASSED** (7/7 unit tests)                                         |

## 5. Remaining Blockers

- If running `pnpm test:e2e` (Playwright), set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` for an existing admin account, or create a dedicated E2E admin account locally.
- Admin UI controls for Order Refunds, Bulk CSV Import, and Free-Delivery Threshold remain pending approval for the next task.
