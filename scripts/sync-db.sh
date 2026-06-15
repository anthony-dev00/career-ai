#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PRISMA_DIR="$ROOT_DIR/packages/db"
PRISMA_CONFIG_FILE="$PRISMA_DIR/prisma.config.ts"
PRISMA_ENV_FILE="$PRISMA_DIR/.env"
SERVICE_DIR="$ROOT_DIR/apps/service"
SERVICE_MODELS_FILE="$SERVICE_DIR/app/models.py"

if ! command -v pnpm >/dev/null 2>&1; then
  echo "pnpm is required but not installed."
  exit 1
fi

if ! command -v sqlacodegen >/dev/null 2>&1; then
  echo "sqlacodegen is required but not installed."
  exit 1
fi

if [ ! -f "$PRISMA_CONFIG_FILE" ]; then
  echo "Prisma config not found: $PRISMA_CONFIG_FILE"
  exit 1
fi

if [ ! -f "$PRISMA_ENV_FILE" ]; then
  echo "Prisma env file not found: $PRISMA_ENV_FILE"
  exit 1
fi

if [ ! -d "$SERVICE_DIR" ]; then
  echo "Service app directory not found: $SERVICE_DIR"
  exit 1
fi

# Prisma 6+ moved the datasource URL out of schema.prisma and into
# prisma.config.ts as `url: process.env.DATABASE_URL`. Parse the env
# variable name out of that, falling back to the legacy `env("...")` form
# from schema.prisma for older repos.
DB_ENV_VAR="$(grep -Eo 'process\.env\.[A-Z_][A-Z0-9_]*' "$PRISMA_CONFIG_FILE" | head -n1 | sed -E 's/process\.env\.//')"

if [ -z "$DB_ENV_VAR" ]; then
  DB_ENV_VAR="$(grep -Eo 'env\("([^"]+)"\)' "$PRISMA_CONFIG_FILE" | head -n1 | sed -E 's/env\("([^"]+)"\)/\1/')"
fi

if [ -z "$DB_ENV_VAR" ]; then
  echo "Could not determine datasource env var from $PRISMA_CONFIG_FILE"
  exit 1
fi

echo "Applying Prisma schema from: $PRISMA_CONFIG_FILE"
(
  cd "$PRISMA_DIR"
  pnpm exec prisma db push --config "$PRISMA_CONFIG_FILE"
)

echo "Loading database URL from: $PRISMA_ENV_FILE ($DB_ENV_VAR)"
set -a
source "$PRISMA_ENV_FILE"
set +a

DATABASE_URL_VALUE="${!DB_ENV_VAR:-}"
if [ -z "$DATABASE_URL_VALUE" ]; then
  echo "$DB_ENV_VAR is not set in $PRISMA_ENV_FILE"
  exit 1
fi

echo "Generating SQLAlchemy models in: $SERVICE_MODELS_FILE"
sqlacodegen "$DATABASE_URL_VALUE" > "$SERVICE_MODELS_FILE"

if [ ! -s "$SERVICE_MODELS_FILE" ]; then
  echo "Failed to generate models file: $SERVICE_MODELS_FILE"
  exit 1
fi

echo "Done."
