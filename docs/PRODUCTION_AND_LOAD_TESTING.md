# PK Groceries — Production Infrastructure, Payments, Notifications & Load Testing

## Required Production Environment Variables

### Core & Edge Security

- `NODE_ENV=production`
- `DATABASE_URL` — PostgreSQL 16+ connection string (use `?connection_limit=20&pool_timeout=15` or PgBouncer in production)
- `JWT_SECRET` — minimum 32 random characters
- `CORS_ORIGINS` — comma-separated HTTPS web/admin origins (no wildcards)
- `TRUSTED_HOSTS` — comma-separated API hostnames
- `TRUSTED_PROXY_CIDRS` — exact reverse-proxy CIDRs (e.g., load balancer / Cloudflare / Nginx proxy IPs)

### Payments (Optional — never simulated when absent)

- `UPI_QR_IMAGE_URL` — HTTPS URL to verified store UPI QR image (required to enable `UPI_MANUAL`)
- `RAZORPAY_KEY_ID` — Razorpay live/test Key ID
- `RAZORPAY_KEY_SECRET` — Razorpay Key Secret
- `RAZORPAY_WEBHOOK_SECRET` — Razorpay Webhook Secret (verified via HMAC-SHA256 `X-Razorpay-Signature`)

### Notifications (Optional — outbox marks `SKIPPED_UNCONFIGURED` when absent)

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — transactional email
- `EXPO_ACCESS_TOKEN` — Expo Push notifications
- `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` — WhatsApp Business API

## Database Backups & Restore Verification

```sh
DATABASE_URL="$DATABASE_URL" ./scripts/backup-db.sh ./backups
TARGET_DATABASE_URL="$STAGING_DATABASE_URL" ./scripts/restore-db.sh ./backups/pk_groceries_<timestamp>.dump
```

## Staging Load Testing (k6)

Run only against a staging environment (never production):

```sh
TARGET_VUS=200 API_URL=https://staging-api.example.com k6 run loadtests/pk-groceries-k6.js
TARGET_VUS=500 API_URL=https://staging-api.example.com k6 run loadtests/pk-groceries-k6.js
```

Target thresholds: `< 1%` error rate, `p50 < 150ms`, `p95 < 500ms`, `p99 < 1000ms`.
