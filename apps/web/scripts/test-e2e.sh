#!/usr/bin/env sh
set -e

export DATABASE_URL="${DATABASE_URL:-postgresql://test:test@localhost:5433/thorneai_test}"
export TEST_DATABASE_URL="${TEST_DATABASE_URL:-postgresql://test:test@localhost:5433/thorneai_test}"
export SHADOW_DATABASE_URL="${SHADOW_DATABASE_URL:-postgresql://test:test@localhost:5433/thorneai_shadow}"
# Reuse a running dev server on :3000 by default; CI can override to false.
export PLAYWRIGHT_REUSE_EXISTING_SERVER="${PLAYWRIGHT_REUSE_EXISTING_SERVER:-true}"

playwright install chromium
pnpm exec tsx ../../packages/test-utils/src/e2e-pregame.ts

# `pnpm test:e2e -- <args>` may pass a leading `--` through to this script.
if [ "$1" = "--" ]; then
  shift
fi

exec playwright test --config playwright.config.ts "$@"
