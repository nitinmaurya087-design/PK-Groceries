# Final Security & Backup Verification Report — PK Groceries

Updated: 2026-12-06

## 1. Secrets & Git Hygiene — **VERIFIED**

- Only `.env.example` is tracked in Git; `.env` and `.env.staging.local` are ignored via `.gitignore`.
- No secrets, tokens, or passwords were printed or committed.

## 2. Dependency Security Audit (`pnpm audit`) — **FAILED (Residual Major Upgrades)**

Safe semver-compatible overrides in [pnpm-workspace.yaml](file:///Users/nitinmaurya/PK-Groceries/pnpm-workspace.yaml) reduced advisories from `53 -> 32` (`--prod`: `45 -> 30`, **0 critical**), with all tests and builds passing.

| Audit Scope         | Before                                      | After                                          |
| :------------------ | :------------------------------------------ | :--------------------------------------------- |
| `pnpm audit`        | 53 (`4 low`, `18 mod`, `31 high`, `0 crit`) | **32** (`0 low`, `8 mod`, `24 high`, `0 crit`) |
| `pnpm audit --prod` | 45 (`1 low`, `16 mod`, `28 high`, `0 crit`) | **30** (`0 low`, `7 mod`, `23 high`, `0 crit`) |

### Diff Note (`29/28` -> `32/30`)

- **+2 High (`image-size` `<=2.0.2`, prod build-time)**: Under `apps/mobile -> expo -> metro -> image-size`. Intentionally excluded from `pnpm-workspace.yaml` overrides because `image-size@2` breaks Metro bundling (`TypeError: getImageSize is not a function`).
- **+1 Moderate (`ajv` `<8.18.0`, dev-only)**: Under `apps/api -> @nestjs/cli -> @angular-devkit/core -> ajv`. Intentionally excluded from global overrides because overriding `ajv` breaks `@eslint/eslintrc`. Neither is reachable in production API runtime.

### Staged Migration Plan for Residual Major Upgrades

1. **Zod 4 (`apps/api`, `apps/mobile`, `packages/shared`)** — _High_:
   - Current: `^3.24.1`; Patched: `>=4.6.6`.
   - Breaking changes: `z.record()`, `.superRefine()`, error formatting (`ZodError.issues` vs `.errors`), and `ValidationPipe` / schema helpers.
   - Rollback: revert `package.json` + `pnpm-lock.yaml` commit.
2. **NestJS 11 (`apps/api`)** — _Moderate_:
   - Current: `@nestjs/core@^10.4.15`, `@nestjs/common@^10.4.15`, `@nestjs/platform-express@^10.4.15`; Patched: `>=11.1.18`.
   - Breaking changes: Express v5 path matching (`*` wildcards), `@nestjs/jwt` / `@nestjs/throttler` peer compatibility, lifecycle hook ordering.
   - Rollback: revert `apps/api/package.json` + `pnpm-lock.yaml`.
3. **Expo SDK 54+ / `@expo/cli` (`apps/mobile`)** — _Moderate/High (build-time CLI)_:
   - Affected transitive CLI packages: `tar <8.0.2`, `glob`, `minimatch`, `uuid`. Not shipped in Android runtime bundle, but requires Expo SDK upgrade (`npx expo install --fix`) and full native/EAS rebuild.
   - Rollback: revert `apps/mobile/package.json` + `pnpm-lock.yaml`.
4. **Prisma (`packages/database`)** — _High (CLI/build-time)_:
   - `prisma` -> `@prisma/config` -> `deepmerge-ts <8.0.0`. Tracked for next Prisma major upgrade (`prisma@7`/`8`).

## 3. Database Backup & Restore Integrity — **VERIFIED**

- `pg_dump -Fc` -> `createdb pk_groceries_restore_verify_20261206` -> `pg_restore --no-owner --no-privileges` -> read-only verification (`11` completed migrations, `34` tables, `13` categories, `53` products) -> `dropdb` completed cleanly with original `pk_groceries` database untouched.
