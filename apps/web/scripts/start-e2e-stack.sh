#!/usr/bin/env sh
# Start the full E2E test stack (auth :4000, print :3200, web :3000) once and
# keep it running. Then use `pnpm test:e2e` as many times as you like —
# Playwright detects all three are up and skips the slow cold-start.
#
# Usage:
#   Terminal 1:  pnpm test:stack
#   Terminal 2:  pnpm test:e2e   (fast — reuses the running stack)
#
# Stop with Ctrl+C. To force a clean rebuild pass CLEAN_NEXT=true.
set -e

export DATABASE_URL="${DATABASE_URL:-postgresql://test:test@localhost:5433/thorneai_test}"
export TEST_DATABASE_URL="${TEST_DATABASE_URL:-postgresql://test:test@localhost:5433/thorneai_test}"
export SHADOW_DATABASE_URL="${SHADOW_DATABASE_URL:-postgresql://test:test@localhost:5433/thorneai_shadow}"
export REDIS_URL="${REDIS_URL:-redis://localhost:6380/3}"
export TEST_REDIS_URL="${TEST_REDIS_URL:-redis://localhost:6380/3}"
export INTERNAL_API_KEY="${INTERNAL_API_KEY:-test-internal-key}"
export COOKIE_SIGNING_SECRET="${COOKIE_SIGNING_SECRET:-test-cookie-secret}"
export AUTH_APP_URL="${AUTH_APP_URL:-http://127.0.0.1:4000}"
export WEB_APP_URL="${WEB_APP_URL:-http://127.0.0.1:3000}"
export APP_URL="${APP_URL:-http://127.0.0.1:3000}"
export NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-http://127.0.0.1:3000}"
export THORNEAI_SECRET="${THORNEAI_SECRET:-test-thorneai-secret-must-be-32-chars-long}"
export PRINT_SECRET="${PRINT_SECRET:-dev-local-secret-for-testing-only-32chars}"
export PRINT_APP_URL="${PRINT_APP_URL:-http://localhost:3200}"
export BETTER_AUTH_URL="${BETTER_AUTH_URL:-http://127.0.0.1:4000}"
export JWT_ISSUER="${JWT_ISSUER:-http://127.0.0.1:4000}"
export NODE_ENV="${NODE_ENV:-test}"

# Start the print app in the background (Playwright manages it separately in
# the webServer array, but when using test:stack directly we own it here).
(cd ../../apps/print && PRINT_SECRET="$PRINT_SECRET" PRINT_APP_URL="$PRINT_APP_URL" NODE_ENV="$NODE_ENV" pnpm run dev:e2e) &
PRINT_PID=$!
trap 'kill $PRINT_PID 2>/dev/null; exit' INT TERM

exec node scripts/playwright-e2e-stack.mjs
