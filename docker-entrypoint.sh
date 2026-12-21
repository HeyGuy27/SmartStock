#!/bin/sh
# Seeds the SQLite database on first run only, then starts the backend.
# A database that already exists (and is non-empty) is left untouched, so restarts
# and `docker compose up` re-runs keep their data. To start over from the pristine
# seed state: `docker compose down -v` (deletes the volume), then `docker compose up`.
set -e

DB_PATH="${DB_PATH:-/data/smartstock.db}"
export DB_PATH
mkdir -p "$(dirname "$DB_PATH")"

if [ ! -s "$DB_PATH" ]; then
  echo "No database at $DB_PATH — seeding demo data (first run only)..."
  (cd /app/backend && node db/seed.js)
else
  echo "Using existing database at $DB_PATH"
fi

cd /app/backend
exec "$@"
