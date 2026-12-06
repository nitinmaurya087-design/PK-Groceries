# PK Groceries — Production Deployment Checklist

## 1. PostgreSQL 16+ Database

- Provision managed PostgreSQL 16+ with SSL enabled and automated daily snapshots.
- Configure `DATABASE_URL` with connection pooling (`?connection_limit=20&pool_timeout=15` or PgBouncer).
- Apply migrations without resetting: `pnpm --filter @pk-groceries/database exec prisma migrate deploy`.
- Verify schema & readiness: `GET /api/health/ready`.

## 2. Backend API (`apps/api`)

- Set `NODE_ENV=production` and `JWT_SECRET` (minimum 32 random bytes).
- Set exact HTTPS `CORS_ORIGINS`, `TRUSTED_HOSTS`, and `TRUSTED_PROXY_CIDRS` matching the reverse proxy / CDN / load balancer.
- Verify HTTPS proxy forwarding so `HttpOnly`, `Secure`, `SameSite=Lax` session cookies (`pk_session`, `pk_refresh`) operate over TLS.
- Schedule daily expired refresh-token pruning: `pnpm --filter @pk-groceries/api sessions:prune`.

## 3. Customer Web (`apps/web`) & Admin Dashboard (`apps/admin`)

- Deploy `apps/web` and `apps/admin` (Vercel or Node 22+ behind HTTPS) with `NEXT_PUBLIC_API_URL` and `API_URL` pointing to the HTTPS API origin.
- Verify `CORS_ORIGINS` includes both customer web and admin origins.

## 4. Payments, Notifications & Object Storage

- Configure `UPI_QR_IMAGE_URL` for manual UPI, and `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` for Razorpay.
- Configure `SMTP_*`, `EXPO_ACCESS_TOKEN`, and `WHATSAPP_*` if external notifications are enabled.
- Configure S3/R2/Cloudinary URLs for product images (`imageUrl`).

## 5. Backups, Monitoring & Pre-Launch Verification

- Schedule `scripts/backup-db.sh` and test `scripts/restore-db.sh` against a staging DB.
- Run `loadtests/pk-groceries-k6.js` at 200–500 VUs against staging.
- Replace all `isDemo=true` sample products with owner-verified catalogue via `POST /v1/admin/products/import` or `/products`.
- Enter owner-confirmed serviceable pincodes, delivery charges, and minimum order in `/settings`.
