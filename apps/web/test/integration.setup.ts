/**
 * Per-worker setup for `apps/web` integration tests.
 *
 * Path B test isolation (2026-04-29):
 *   • DB: per-test TRUNCATE is GONE. Migration + ONE-TIME truncate happen
 *     in vitest-global-setup.ts before any workers start. Tests share an
 *     accumulating DB across files within a single run; isolation comes
 *     from scoped queries + cuid2-based unique IDs (factories use a
 *     per-process random `seq()` offset). This eliminates the cross-suite
 *     collision when apps/auth + apps/web run in parallel.
 *   • Redis: per-test FLUSH is KEPT. Rate limiters and other Redis-backed
 *     counters need a clean per-test slate or they trip mid-suite.
 *
 * Env vars (DATABASE_URL, REDIS_URL, INTERNAL_API_KEY, NODE_ENV) are
 * pinned via `test.env` in `vitest.integration.config.ts`.
 */
import { afterAll, beforeEach } from "vitest";

import { disconnectAll, flushTestRedis } from "@thorneai/test-utils";

beforeEach(async () => {
  await flushTestRedis();
});

afterAll(async () => {
  await disconnectAll();
});
