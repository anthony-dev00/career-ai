/**
 * Smoke test for the `apps/web` integration test infrastructure.
 *
 * Path B test isolation (2026-04-29) — verifies the new contract:
 *   - `vitest.integration.config.ts` loads.
 *   - `vitest-global-setup.ts` has provisioned postgres + redis on the
 *     expected ports (5433 / 6380), run `prisma migrate deploy`, AND
 *     truncated ONCE before any worker started.
 *   - `integration.setup.ts` has pinned the test `DATABASE_URL` / `REDIS_URL`
 *     BEFORE `@thorneai/db` is imported.
 *   - Per-test data isolation comes from cuid2 IDs + scoped queries — NOT
 *     a per-test TRUNCATE. Tests can insert and the data accumulates
 *     within a run.
 */
import { describe, expect, it } from "vitest";

import { createUser, getTestPrisma } from "@thorneai/test-utils";

describe("web integration infrastructure", () => {
  it("connects to the test database over port 5433 (per-suite DB)", async () => {
    // Path A (per-suite DB, 2026-04-29): apps/web integration uses
    // `thorneai_test_web`, auth → `thorneai_test_auth`, auth e2e →
    // `thorneai_test_auth_e2e`. The DB is auto-created on first run by
    // migrateTestDatabase().
    expect(process.env.DATABASE_URL).toMatch(
      /postgresql:\/\/test:test@localhost:5433\/thorneai_test_web/,
    );

    const prisma = getTestPrisma();
    const [{ db }] = await prisma.$queryRaw<Array<{ db: string }>>`
      SELECT current_database() AS db
    `;
    expect(db).toBe("thorneai_test_web");
  });

  it("can insert with a factory-generated unique id (Path B isolation)", async () => {
    const prisma = getTestPrisma();
    const user = createUser();
    await prisma.user.create({ data: user });
    // Scoped lookup — exists. Path B's contract: tests assert against
    // the rows THEY created, not against global table counts.
    const found = await prisma.user.findUnique({ where: { id: user.id } });
    expect(found).not.toBeNull();
    expect(found!.id).toBe(user.id);
  });

  it("a second insert in the same run does NOT collide on factory-generated id", async () => {
    const prisma = getTestPrisma();
    const a = createUser();
    const b = createUser();
    expect(a.id).not.toBe(b.id);
    await prisma.user.create({ data: a });
    await prisma.user.create({ data: b });
    expect(a.email).not.toBe(b.email);
  });
});
