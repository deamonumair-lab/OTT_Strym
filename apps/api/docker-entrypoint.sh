#!/bin/sh
set -e

echo "[api] Ensuring database schema is pushed..."
pnpm --filter @ott/api exec prisma db push --skip-generate

if [ "${SEED_DB:-false}" = "true" ]; then
  echo "[api] Running database seed (SEED_DB=true)..."
  pnpm --filter @ott/api db:seed
fi

echo "[api] Starting NestJS API server..."
exec node apps/api/dist/main.js
