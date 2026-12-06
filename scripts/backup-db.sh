#!/usr/bin/env sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL must be set." >&2
  exit 1
fi

CLEAN_URL="$(printf '%s' "$DATABASE_URL" | sed -E 's/([?&])schema=[^&]*&?/\1/g; s/[?&]$//')"
BACKUP_DIR="${1:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="$BACKUP_DIR/pk_groceries_${STAMP}.dump"

pg_dump --format=custom --no-owner --no-privileges --file="$OUT_FILE" "$CLEAN_URL"
echo "Created PostgreSQL backup: $OUT_FILE"
