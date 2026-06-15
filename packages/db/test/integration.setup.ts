/**
 * Per-file setup for `@thorneai/db` integration tests.
 *
 * Global concerns (docker boot, `prisma migrate deploy`) are handled by
 * `packages/test-utils/src/vitest-global-setup.ts`. This file:
 *
 *   1. Truncates every table between test files so migration/CRUD checks start
 *      from a deterministic empty DB.
 *   2. Disconnects Prisma on teardown so vitest workers exit cleanly.
 *
 * Env vars (DATABASE_URL, NODE_ENV) are pinned via `test.env` in
 * `vitest.integration.config.ts`. Vitest applies those before any module
 * loads, so module-scope Prisma construction sees the test DB. Assigning to
 * `process.env` in this file would run too late — ESM hoists static imports
 * above the module body.
 */
import { afterAll, beforeEach } from "vitest";

import {
  disconnectAll,
  resetDatabase,
  resetSeq,
} from "../../test-utils/src/index.js";

beforeEach(async () => {
  resetSeq();
  await resetDatabase();
});

afterAll(async () => {
  await disconnectAll();
});
