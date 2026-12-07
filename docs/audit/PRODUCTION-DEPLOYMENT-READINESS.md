# Production Deployment Readiness — PK Groceries

Updated: 2026-12-06

## Verified Controls

- PostgreSQL 16 schema + 11 Prisma migrations (`prisma validate`, `migrate status`, `migrate deploy` in Docker staging).
- Isolated `pg_dump -Fc` / `pg_restore` verification (`11` migrations, `34` tables).
- Docker staging `api` + `postgres` healthy (`http://127.0.0.1:4000/api/health/ready` returning `200`).
- Playwright E2E (`3/3` passed), unit + integration tests (`23/23` passed), production builds (`6/6` passed).
- `k6` load testing (`100%` HTTP 200 across 1-VU, 50-VU `188 req/s`, and 100-VU `214 req/s` with trusted proxy; `429` throttling verified).

## Remaining External Setup Before Production Cutover

- Production HTTPS domain, TLS reverse proxy, `CORS_ORIGINS`, `TRUSTED_HOSTS`, `TRUSTED_PROXY_CIDRS`, `JWT_SECRET`, `DATABASE_URL` with pooling (`?connection_limit=20&pool_timeout=15`).
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `UPI_QR_IMAGE_URL`.
- `SMTP_*`, `EXPO_ACCESS_TOKEN`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.
- `EXPO_PUBLIC_API_URL` set to production HTTPS API URL prior to `eas build --platform android --profile production`.
- Physical Android device QA on preview APK and `pnpm audit --prod` major-upgrade triage.
