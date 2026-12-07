# Final Production Readiness Checklist — PK Groceries

Generated: 2026-12-06

## 1. Infrastructure & Environment

- [ ] **Production Domain & HTTPS**: Provision HTTPS domains for Web, Admin, and API behind TLS reverse proxy; enforce `NODE_ENV=production` and `REQUIRE_HTTPS` (cannot be `false` in production).
- [ ] **CORS & Trusted Hosts**: Set exact `CORS_ORIGINS`, `TRUSTED_HOSTS`, and `TRUSTED_PROXY_CIDRS` in production secrets (never wildcards).
- [ ] **Production Database Isolation**: Provision dedicated PostgreSQL 16+ instance separate from local/staging; configure `DATABASE_URL` with connection pooling (`?connection_limit=20&pool_timeout=15` or PgBouncer).
- [ ] **Migrations**: Run `pnpm --filter @pk-groceries/database exec prisma migrate deploy` against production DB (all 11 migrations verified).
- [ ] **Secrets Management**: Store `JWT_SECRET` (32+ random chars), `DATABASE_URL`, Razorpay, SMTP, Expo, and WhatsApp secrets in host/cloud secret manager (never committed to Git).

## 2. Backup, Monitoring & Rollback

- [x] **Backup & Restore Verified (Isolated)**: `pg_dump -Fc` + `pg_restore --no-owner --no-privileges` verified on `pk_groceries_restore_verify_20261206` (`11` migrations, `34` tables).
- [ ] **Automated Daily Backups**: Schedule daily `scripts/backup-db.sh` runs to off-host encrypted storage with retention policy.
- [ ] **Monitoring & Alerting**: Monitor `/api/health/live`, `/api/health/ready`, `GET /v1/admin/notifications/metrics` (outbox dead-letter count), and container CPU/memory/5xx rates.
- [ ] **Rollback Plan**: Tag container images (`apps/api/Dockerfile`) before deploy; retain pre-deploy `pg_dump -Fc` snapshot to restore if a migration rollback is needed.

## 3. Application, Security & Performance

- [x] **Web & Admin Production Builds**: `next build` passes for `apps/web` (17 routes) and `apps/admin` (16 routes).
- [x] **API Security & Rate Limiting**: `helmet()`, `ValidationPipe`, `ThrottlerModule` (`100` req/60s/IP), and server-side integer-paise pricing verified.
- [x] **Load Capacity (100 VUs)**: `k6` 100-VU trusted-proxy test passed all thresholds (`367.12 req/s`, `100.00%` success, `p50=4.87ms`, `p95=52.61ms`, `p99=76.79ms`).
- [ ] **Dependency Security Triage**: Review/schedule major upgrades for `pnpm audit --prod` (`30` advisories: `7 moderate`, `23 high`, `0 critical` — `zod 4`, `@nestjs/core 11`, Expo SDK 54+, Prisma CLI `deepmerge-ts`).

## 4. Mobile & External Providers (Remaining Release Blockers)

- [x] **Android Preview APK**: EAS build `f04c25e3-645d-43ed-bb17-e558324394a6` `FINISHED` (`67,514,653` bytes).
- [ ] **Physical Android Device QA**: Install preview APK via `adb install -r` on physical device and complete the full QA checklist.
- [ ] **Production Android AAB**: Set `EXPO_PUBLIC_API_URL` to production HTTPS API URL and run `eas build --platform android --profile production`.
- [ ] **Razorpay Test-Mode Verification**: Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` and verify test checkout, webhooks, and refunds before switching to live keys.
- [ ] **Notification Providers**: Configure `SMTP_*`, `EXPO_ACCESS_TOKEN`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` and verify real delivery to authorized test recipients.
