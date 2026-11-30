#!/usr/bin/env bash
# Saves a dated copy of the Stilus LMS database and keeps the newest 14.
# Run it from anywhere:   bash /data/openstax-lms/app/deploy/backup-db.sh
# The copies go to a "backups" folder beside the app folder (override with BACKUP_DIR).
#
# To restore one:  gunzip -c <file> | docker exec -i <container> psql -U <user> -d <database>
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/../backups}"
KEEP=14

# The connection address from .env:  postgresql://user:password@host:port/database
URL="$(grep -E '^DATABASE_URL=' "$APP_DIR/.env" | head -n 1 | cut -d= -f2- | tr -d '"'"'")"
if [ -z "$URL" ]; then echo "DATABASE_URL was not found in $APP_DIR/.env" >&2; exit 1; fi
REST="${URL#*://}"
DB_USER="${REST%%[:@]*}"
DB_NAME="${REST##*/}"; DB_NAME="${DB_NAME%%\?*}"

DB_CONTAINER="${DB_CONTAINER:-$(docker ps --filter publish=5432 --format '{{.Names}}' | head -n 1)}"
if [ -z "$DB_CONTAINER" ]; then echo "No running database container was found. Set DB_CONTAINER=<name>." >&2; exit 1; fi

mkdir -p "$BACKUP_DIR"
FILE="$BACKUP_DIR/stilus-$(date +%Y-%m-%d-%H%M).sql.gz"
if ! docker exec "$DB_CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" | gzip > "$FILE"; then
  echo "pg_dump failed; no backup was kept." >&2; rm -f "$FILE"; exit 1
fi
if [ ! -s "$FILE" ] || [ "$(gunzip -c "$FILE" | head -c 200 | wc -c)" -lt 50 ]; then
  echo "The backup came out empty; it was not kept." >&2; rm -f "$FILE"; exit 1
fi
ls -1t "$BACKUP_DIR"/stilus-*.sql.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "Saved $FILE ($(du -h "$FILE" | cut -f1)); keeping the newest $KEEP."
