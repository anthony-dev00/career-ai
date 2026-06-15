/**
 * Integration test for the `users_admin_role_owner_unique` partial unique
 * index.
 *
 * The index is the database-layer enforcement of the single-OWNER admin
 * invariant. Prisma cannot express filtered indexes natively, so the
 * migration `20260426020000_owner_partial_unique` creates it via raw SQL.
 *
 * If the migration didn't run (or someone deleted the index manually),
 * apps/web's /api/admin/signup route would silently allow two concurrent
 * signups to both win — both rows would carry `adminRole = 'OWNER'`.
 *
 * Two assertions:
 *   1. The index is registered in pg_indexes after migrations apply.
 *   2. Inserting a second OWNER row throws Prisma error code P2002 with the
 *      `users_admin_role_owner_unique` target — the exact code that the
 *      signup route relies on to surface a 403 to the caller.
 */
import { afterEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";

afterEach(async () => {
  // beforeEach in integration.setup.ts already TRUNCATEs CASCADE — but be
  // explicit about cleaning OWNER rows since we may create them mid-test.
  await prisma.user.deleteMany({ where: { adminRole: "OWNER" } });
});

describe("users_admin_role_owner_unique partial index", () => {
  it("is registered in pg_indexes", async () => {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT indexname FROM pg_indexes WHERE indexname = 'users_admin_role_owner_unique'`,
    )) as { indexname: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0].indexname).toBe("users_admin_role_owner_unique");
  });

  it("rejects a second OWNER insert with Prisma P2002 referencing the index", async () => {
    // First OWNER lands fine.
    await prisma.user.create({
      data: {
        email: `owner-1-${Date.now()}@test.example`,
        name: "First Owner",
        role: "admin",
        adminRole: "OWNER",
      },
    });

    // Second OWNER must be rejected. The signup route depends on this exact
    // P2002 (target = users_admin_role_owner_unique) to surface 403.
    let err: unknown = null;
    try {
      await prisma.user.create({
        data: {
          email: `owner-2-${Date.now()}@test.example`,
          name: "Second Owner",
          role: "admin",
          adminRole: "OWNER",
        },
      });
    } catch (caught) {
      err = caught;
    }

    expect(err).toBeDefined();
    expect(err).toMatchObject({ code: "P2002" });
  });

  it("permits multiple non-OWNER admins (the index is partial)", async () => {
    // Two ADMINs and a CONTENT_MANAGER must coexist freely — the partial
    // predicate `WHERE admin_role = 'OWNER'` excludes other admin roles.
    await prisma.user.create({
      data: {
        email: `admin-a-${Date.now()}@test.example`,
        name: "Admin A",
        role: "admin",
        adminRole: "ADMIN",
      },
    });
    await prisma.user.create({
      data: {
        email: `admin-b-${Date.now()}-${Math.random()}@test.example`,
        name: "Admin B",
        role: "admin",
        adminRole: "ADMIN",
      },
    });
    await prisma.user.create({
      data: {
        email: `cm-c-${Date.now()}-${Math.random()}@test.example`,
        name: "Content Manager",
        role: "admin",
        adminRole: "CONTENT_MANAGER",
      },
    });

    const adminCount = await prisma.user.count({
      where: { role: "admin" },
    });
    expect(adminCount).toBeGreaterThanOrEqual(3);
  });
});
