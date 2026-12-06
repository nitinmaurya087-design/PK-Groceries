# PK Groceries — Production & Staging Deployment Guide

## 1. PostgreSQL 16+ Database & Docker

- Staging compose stack: `docker-compose.staging.yml` (runs PostgreSQL 16 + `migrate` + `api` with `pg_staging_data`).
- Production: Provision managed PostgreSQL 16+ with SSL enabled and automated daily snapshots.
- Configure `DATABASE_URL` with connection pooling (`?connection_limit=20&pool_timeout=15` or PgBouncer).
- Apply migrations without resetting: `pnpm --filter @pk-groceries/database exec prisma migrate deploy`.
- Verify schema & readiness: `GET /api/health/ready` (`{"status":"ready","database":"connected"}`).

## 2. Backend API (`apps/api`)

- Set `NODE_ENV=production` and `JWT_SECRET` (minimum 32 random bytes).
- Set exact HTTPS `CORS_ORIGINS`, `TRUSTED_HOSTS`, and `TRUSTED_PROXY_CIDRS` matching the reverse proxy / CDN / load balancer.
- Verify HTTPS proxy forwarding so `HttpOnly`, `Secure`, `SameSite=Lax` session cookies (`pk_session`, `pk_refresh`) operate over TLS.
- Verify Razorpay raw-body webhook capture (`rawBody: true` in `apps/api/src/main.ts`) and ensure proxy does not alter raw request bytes on `/api/v1/payments/razorpay/webhook`.
- Schedule daily expired refresh-token pruning: `pnpm --filter @pk-groceries/api sessions:prune`.

## 3. Customer Web (`apps/web`) & Admin Dashboard (`apps/admin`)

- Build & deploy `apps/web` and `apps/admin` (Vercel or Node 22+ behind HTTPS) with `NEXT_PUBLIC_API_URL` and `API_URL` pointing to the HTTPS API origin.
- Verify `CORS_ORIGINS` includes both customer web and admin origins.

## 4. Android Application (`apps/mobile`)

- Preserve EAS Project ID (`cccc1cdf-8017-430b-85bd-ad027a7d805e`), Android package (`in.pkgroceries.customer`), and remote keystore (`Build Credentials F0MFZxkktf`).
- Configure an owner-approved HTTPS `EXPO_PUBLIC_API_URL` in `apps/mobile/eas.json` (`build.preview.env` / `build.production.env`) or EAS Environment Variables before triggering any new build (`resolveMobileApiConfig` rejects `localhost` and non-HTTPS URLs in non-dev builds).

## 5. Payments, Notifications, Invoices & Object Storage

- **Payments**: `UPI_QR_IMAGE_URL` for Manual UPI; `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` for Razorpay (verify test mode before live).
- **Notifications**: `SMTP_WEBHOOK_URL`, `SMTP_FROM` (optional `SMTP_WEBHOOK_SECRET`), `EXPO_ACCESS_TOKEN`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`.
- **GST Invoices**: `BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_GSTIN`, `BUSINESS_DEFAULT_GST_RATE_PERCENT`.
- **Storage**: `STORAGE_PROVIDER=local` (default) or `STORAGE_PROVIDER=s3` with `STORAGE_S3_BUCKET`, `STORAGE_S3_ENDPOINT`, `STORAGE_S3_REGION`, `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`, optional `STORAGE_S3_PUBLIC_BASE_URL`.

## 6. Backups, Monitoring & Pre-Launch Verification

- Schedule `scripts/backup-db.sh` and verify `scripts/restore-db.sh` against a disposable DB.
- Monitor health & readiness: `GET /api/health/live`, `GET /api/health/ready`, `GET /api/v1/admin/notifications/metrics`, and `GET /api/v1/admin/config-readiness`.
- Run `loadtests/pk-groceries-k6.js` against staging before production cutover.
- Replace all `isDemo=true` sample products with owner-verified catalogue via `POST /v1/admin/products/import` or Admin `/products`.
- Enter owner-confirmed serviceable pincodes, delivery charges, and minimum order in Admin `/settings`.
