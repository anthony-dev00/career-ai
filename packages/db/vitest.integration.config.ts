import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

/**
 * Integration test config for `@thorneai/db`.
 *
 * Purpose: guard the migration history and the core Prisma schema against silent
 * drift. These tests run against the real test Postgres container (docker-compose
 * `test` profile → port 5433) via the shared helpers in `packages/test-utils`.
 *
 * Why a separate config instead of folding into `vitest.config.ts`?
 *   - `vitest.config.ts` runs pure unit tests (content-hash, yjs-codec) that must
 *     stay fast and Docker-less.
 *   - Integration tests need `globalSetup` to boot services and run
 *     `prisma migrate deploy`. That would make the unit lane flaky for anyone
 *     without Docker running locally.
 *
 * Files are discovered under `test/integration/**\/*.test.ts` so the unit tree
 * (`test/unit/`) stays untouched and `pnpm test:unit` remains a fast feedback loop.
 */
export default defineConfig({
  root: ROOT,
  test: {
    globals: false,
    environment: "node",
    include: ["test/integration/**/*.test.ts"],
    globalSetup: ["../test-utils/src/vitest-global-setup.ts"],
    setupFiles: ["test/integration.setup.ts"],
    testTimeout: 60_000,
    // Test files share one database (TRUNCATE ... CASCADE in `beforeEach`),
    // so they must run serially — `singleFork` alone is not enough, vitest
    // still schedules files concurrently inside a single fork. Disable
    // file-level parallelism to prevent one file's truncate from nuking
    // another file's just-created rows mid-test (FK violations on CI).
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
    fileParallelism: false,
    env: {
      DATABASE_URL: "postgresql://test:test@localhost:5433/thorneai_test",
      NODE_ENV: "test",
    },
  },
});
