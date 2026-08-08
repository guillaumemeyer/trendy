#!/bin/sh
# Trendy PocketBase entrypoint: bootstrap superuser from env, then serve.
# PocketBase auto-applies ./pb_migrations on startup (mounted read-only).

set -e

PB_BIN=/pb/pocketbase
DATA_DIR="${PB_DATA_DIR:-/pb/pb_data}"
ADMIN_EMAIL="${PB_ADMIN_EMAIL:-admin@trendy.example.com}"
ADMIN_PASSWORD="${PB_ADMIN_PASSWORD:-change-me-admin-password}"

mkdir -p "$DATA_DIR"

echo "trendy-pb: starting PocketBase (migrations apply on first serve)…"

# Serve in the background so we can bootstrap the superuser once healthy.
"$PB_BIN" serve --http=0.0.0.0:8080 --dir="$DATA_DIR" &
PB_PID=$!

cleanup() {
  echo "trendy-pb: shutting down (pid $PB_PID)"
  kill "$PB_PID" 2>/dev/null || true
  wait "$PB_PID" 2>/dev/null || true
}
trap cleanup INT TERM

# Wait for /api/health.
for i in $(seq 1 60); do
  if wget -qO- http://127.0.0.1:8080/api/health >/dev/null 2>&1; then
    break
  fi
  if [ "$i" = "60" ]; then
    echo "trendy-pb: PocketBase did not become healthy in time" >&2
    exit 1
  fi
  sleep 1
done

# Idempotent superuser bootstrap (no-op when the admin already exists).
echo "trendy-pb: ensuring superuser ${ADMIN_EMAIL}"
"$PB_BIN" superuser upsert "$ADMIN_EMAIL" "$ADMIN_PASSWORD" --dir="$DATA_DIR" \
  >/dev/null 2>&1 || echo "trendy-pb: warning: superuser upsert failed (continuing)"

echo "trendy-pb: ready at :8080"

wait "$PB_PID"
