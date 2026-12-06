# PK Groceries — Master Project Status

Audit Date: 2026-12-06 (Read-Only Audit)  
Repository: `/Users/nitinmaurya/PK-Groceries` (`main`)

## Executive Summary

- **Estimated Code Implementation Completion**: **~88%** (Backend API, PostgreSQL schema, Customer Web, Admin Dashboard, and Expo Mobile screens are substantially implemented and wired to real APIs).
- **Actual Production Usability / Launch Readiness**: **~58%** (Staging, automated tests, and builds pass, but physical Android app startup crashes on device, live Razorpay/Email/Push/WhatsApp credentials are unconfigured, real store catalog is still demo data, and GST/PDF invoicing is not implemented).

## Key Metrics Observed

| Check / Area                             | Status / Result                                                                                    |
| :--------------------------------------- | :------------------------------------------------------------------------------------------------- |
| Format, Typecheck, Lint                  | Passed (`pnpm format:check`, `tsc --noEmit` 8/8, `eslint` 6/6)                                     |
| Unit & API Integration Tests             | Passed (`23/23` across `shared`, `web`, `mobile`, `admin`, `api`)                                  |
| Playwright E2E Suite                     | Passed (`3/3` in `grocery-journey.spec.ts` + `critical-flows.spec.ts`)                             |
| Production Builds                        | Passed (`6/6`: Next.js `web` 17 routes, `admin` 16 routes, NestJS `api`, Expo `mobile` export)     |
| Prisma Schema & Migrations               | Validated; `11` migrations applied and up to date                                                  |
| Isolated DB Backup & Restore             | Verified (`pg_dump -Fc` -> `pg_restore` into temp DB: `11` migrations, `34` tables)                |
| Docker Staging                           | Healthy (`pk-groceries-api-1` & `pk-groceries-postgres-1` `healthy`)                               |
| k6 Load Testing (100 VUs, Trusted Proxy) | Passed (`367.12 req/s`, `100.00%` success, `p95 = 52.61 ms`)                                       |
| Dependency Audit (`pnpm audit`)          | `32` total (`8 mod`, `24 high`, `0 crit`); `--prod`: `30` (`7 mod`, `23 high`, `0 crit`)           |
| EAS Preview APK                          | Built (`f04c25e3-645d-43ed-bb17-e558324394a6`, `67.51 MB`), **crashes on launch on owner's phone** |

## Critical Blockers & Bugs

1. **Android Startup Crash (`BLOCKED_BY_PHYSICAL_DEVICE`)**: Owner reports preview APK closes immediately on Open; `adb devices -l` is empty and `/Users/nitinmaurya/Desktop/pkgroceries-crash.txt` is `0` bytes. `expo-doctor` flagged missing `expo-constants` peer dependency (`expo-router`) and `eas.json` preview profile lacks `EXPO_PUBLIC_API_URL`.
2. **External Credentials Missing (`BLOCKED_BY_EXTERNAL_CREDENTIALS`)**: Razorpay (`RAZORPAY_*`), SMTP (`SMTP_*`), Expo Push (`EXPO_ACCESS_TOKEN`), and WhatsApp (`WHATSAPP_*`) are not configured in `.env` or `.env.staging.local`.
3. **Demo Data Only in DB**: `52/53` products in PostgreSQL are `isDemo = true` with `stockQty = 0`.
4. **Missing GST/PDF Invoice Module (`NOT_IMPLEMENTED`)**: No tax invoice / PDF generation exists in `apps/api/src`.
5. **Admin Login Explanation**: `ADMIN_EMAIL` / `ADMIN_PASSWORD` are not set in `.env` or `.env.staging.local`, and `seed.ts` does not overwrite `passwordHash` on existing admin rows (`admin@pkgroceries.local`).
