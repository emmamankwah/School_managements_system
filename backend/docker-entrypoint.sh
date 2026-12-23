#!/bin/sh
set -eu

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "[edupulse-backend] Applying Prisma migrations..."
  ./node_modules/.bin/prisma migrate deploy
fi

if [ "${RUN_SEED:-false}" = "true" ]; then
  echo "[edupulse-backend] Running Prisma seed..."
  ./node_modules/.bin/tsx prisma/seed.ts
fi

echo "[edupulse-backend] Starting Next.js API server on port ${PORT:-4000}..."
exec node server.js
