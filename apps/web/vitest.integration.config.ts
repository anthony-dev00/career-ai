import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const WEB_ROOT = path.dirname(fileURLToPath(import.meta.url));

/**
 * Integration test config for `apps/web`.
 *
 * Runs route handlers, lib helpers, and multi-module flows against a REAL
 * PostgreSQL + Redis (docker-compose test profile on ports 5433 / 6380).
 *
 * - `globalSetup` boots the test services (once) and runs `prisma migrate deploy`
 *   via the shared helper in `packages/test-utils`.
 * - `setupFiles` resets the DB + Redis before every test file.
 * - Tests are discovered under `test/**\/integration\/**\/*.test.{ts,tsx}` so we
 *   keep the vertical subtree layout (`dashboard/integration/`,
 *   `curriculum/integration/`, ...).
 * - `pool: "forks"` + `singleFork: true` + `fileParallelism: false` keeps
 *   test files strictly serial. `singleFork` alone is not enough — vitest
 *   still runs files concurrently within a single fork, and that races
 *   against the per-file `TRUNCATE ... CASCADE` in `beforeEach` (one file's
 *   truncate nukes another file's just-created rows, surfacing as FK
 *   violations on CI).
 *
 * See `AGENTS.md` → "Testing — Required" for when to write integration tests.
 */
export default defineConfig({
  root: WEB_ROOT,
  test: {
    globals: true,
    environment: "node",
    include: ["test/**/integration/**/*.test.{ts,tsx}"],
    css: false,
    globalSetup: ["test/vitest.integration-global-setup.ts"],
    setupFiles: ["test/integration.setup.ts"],
    testTimeout: 30_000,
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
    fileParallelism: false,
    env: {
      // Per-suite test DB — apps/web gets its own. See
      // apps/auth/vitest.integration.config.ts for the full split.
      DATABASE_URL: "postgresql://test:test@localhost:5433/thorneai_test_web",
      // Per-suite Redis DB — apps/web gets DB 1 (apps/auth uses DB 0).
      REDIS_URL: "redis://localhost:6380/1",
      NODE_ENV: "test",
      INTERNAL_API_KEY: "test-internal-key",
      PRINT_SECRET: "test-print-secret-must-be-32-chars-long",
      THORNEAI_SECRET: "test-thorneai-secret-must-be-32-chars-long",
    },
  },
  resolve: {
    alias: [
      {
        find: "@",
        replacement: path.resolve(WEB_ROOT, "src"),
      },
      {
        find: /^@thorneai\/db$/,
        replacement: path.resolve(WEB_ROOT, "../../packages/db/dist/index.js"),
      },
      {
        find: /^@thorneai\/db\/(.*)$/,
        replacement: `${path.resolve(WEB_ROOT, "../../packages/db/dist")}/$1.js`,
      },
    ],
  },
});
