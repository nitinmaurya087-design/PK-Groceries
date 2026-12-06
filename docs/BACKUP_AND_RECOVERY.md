# PK Groceries — Backup and Recovery Procedure

## 1. Backup Schedule & Retention

- **Daily automated backup**: Run `scripts/backup-db.sh` daily at 02:00 IST (`Asia/Kolkata`) and upload encrypted `.dump` files to off-site object storage (S3/R2/GCS with server-side encryption).
- **Pre-migration backup**: Always run `scripts/backup-db.sh` immediately before executing `prisma migrate deploy` in staging or production.
- **Retention**: Keep 30 daily backups and 12 monthly backups.

## 2. Creating a Backup

```sh
DATABASE_URL="$DATABASE_URL" ./scripts/backup-db.sh ./backups
```

Note: `scripts/backup-db.sh` strips Prisma's `?schema=...` query parameter automatically so `pg_dump` runs cleanly.

## 3. Restore Verification (Staging Only — Never Overwrite Production During Drills)

```sh
TARGET_DATABASE_URL="$STAGING_DATABASE_URL" ./scripts/restore-db.sh ./backups/pk_groceries_<timestamp>.dump
```

After restoring:

1. Verify `_prisma_migrations` row count matches `packages/database/prisma/migrations`.
2. Run `pnpm exec dotenv run -f .env.staging -- pnpm --filter @pk-groceries/database exec prisma migrate status`.
3. Verify row counts on `Product`, `Order`, `User`, and `StoreSettings`.

## 4. Database Migration Recovery

- If a migration fails in production, **do not** run `prisma migrate reset`.
- Restore the pre-migration `.dump` into a recovery database, verify data integrity, and use `prisma migrate resolve --rolled-back <migration_name>` only after inspecting the database state.
