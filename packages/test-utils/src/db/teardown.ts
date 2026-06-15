import { disposeTestPrisma } from "./setup.js";
import { disconnectTestRedis } from "./redis.js";

/**
 * Gracefully disconnects all shared test clients (Prisma & Redis).
 * Call in `afterAll` or a global teardown file.
 *
 * Uses `disposeTestPrisma` (not `prisma.$disconnect()` directly) so the
 * singleton is nulled — otherwise the next test file's `getTestPrisma()`
 * returns the disconnected client, races against pool re-establishment,
 * and can lose just-committed rows (FK violations observed on CI).
 */
export async function disconnectAll(): Promise<void> {
  // Run both disconnects even if one throws, so we never leak connections.
  const results = await Promise.allSettled([
    disposeTestPrisma(),
    disconnectTestRedis(),
  ]);
  for (const r of results) {
    if (r.status === "rejected") throw r.reason;
  }
}
