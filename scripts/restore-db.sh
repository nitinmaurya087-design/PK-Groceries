#!/usr/bin/env sh
set -eu

if [ -z "${TARGET_DATABASE_URL:-}" ]; then
  echo "TARGET_DATABASE_URL must be set (point to a staging or recovery database, not production without confirmation)." >&2
  exit 1
fi

DUMP_FILE="${1:-}"
if [ -z "$DUMP_FILE" ] || [ ! -f "$DUMP_FILE" ]; then
  echo "Usage: TARGET_DATABASE_URL=... $0 <path-to-dump-file>" >&2
  exit 1
fi

CLEAN_TARGET_URL="$(printf '%s' "$TARGET_DATABASE_URL" | sed -E 's/([?&])schema=[^&]*&?/\1/g; s/[?&]$//')"
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$CLEAN_TARGET_URL" "$DUMP_FILE"
echo "Restored backup $DUMP_FILE into target database."
