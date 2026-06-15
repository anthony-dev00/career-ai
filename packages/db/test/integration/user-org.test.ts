/**
 * CRUD smoke tests for the core identity/billing spine: User, Organization,
 * OrganizationMember.
 *
 * These are NOT exhaustive model tests — they exist to catch schema drift
 * (missing columns, broken defaults, wrong FKs) that `prisma generate` alone
 * will not surface. If any of these ever fail, every downstream service that
 * constructs a PrismaClient is broken.
 */
import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { getTestPrisma } from "../../../test-utils/src/index.js";

function uniqueEmail(tag: string): string {
  return `db-smoke-${tag}-${randomUUID()}@test.example`;
}

function uniqueSlug(tag: string): string {
  return `db-smoke-${tag}-${randomUUID().slice(0, 8)}`;
}

describe("User CRUD", () => {
  it("creates with sensible defaults and is retrievable by email", async () => {
    const prisma = getTestPrisma();
    const email = uniqueEmail("user-defaults");

    const created = await prisma.user.create({
      data: { email, name: "Smoke User" },
    });

    // Defaults declared in schema.prisma should hold at runtime:
    //   status = "ACTIVE", createdAt/updatedAt = now(), id = cuid()
    expect(created.status).toBe("ACTIVE");
    expect(created.id).toMatch(/^[a-z0-9]{10,}$/i);
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toBeInstanceOf(Date);

    const fetched = await prisma.user.findUnique({ where: { email } });
    expect(fetched?.id).toBe(created.id);
  });

  it("rejects duplicate emails via the unique index", async () => {
    const prisma = getTestPrisma();
    const email = uniqueEmail("dup-email");

    await prisma.user.create({ data: { email } });

    await expect(prisma.user.create({ data: { email } })).rejects.toThrow(
      /Unique constraint|P2002/,
    );
  });
});

describe("Organization + OrganizationMember", () => {
  it("persists a user ↔ org membership and reads it back via relation", async () => {
    const prisma = getTestPrisma();

    const user = await prisma.user.create({
      data: { email: uniqueEmail("member-user") },
    });
    const org = await prisma.organization.create({
      data: {
        name: "Smoke Org",
        slug: uniqueSlug("org"),
        loginSlug: uniqueSlug("login"),
        tokenStartDate: new Date(),
      },
    });

    await prisma.organizationMember.create({
      data: {
        userId: user.id,
        organizationId: org.id,
        role: "STUDENT",
      },
    });

    const withMembers = await prisma.organization.findUnique({
      where: { id: org.id },
      include: { members: { include: { user: true } } },
    });

    expect(withMembers?.members).toHaveLength(1);
    expect(withMembers?.members[0]?.user?.id).toBe(user.id);
  });

  it("cascades member rows when the organization is deleted", async () => {
    const prisma = getTestPrisma();

    const user = await prisma.user.create({
      data: { email: uniqueEmail("cascade-user") },
    });
    const org = await prisma.organization.create({
      data: {
        name: "Cascade Org",
        slug: uniqueSlug("cascade"),
        loginSlug: uniqueSlug("cascade-login"),
        tokenStartDate: new Date(),
      },
    });
    await prisma.organizationMember.create({
      data: { userId: user.id, organizationId: org.id, role: "STUDENT" },
    });

    await prisma.organization.delete({ where: { id: org.id } });

    const memberCount = await prisma.organizationMember.count({
      where: { organizationId: org.id },
    });
    expect(memberCount).toBe(0);

    // User itself must survive — deleting an org shouldn't nuke its members'
    // accounts, only the join rows.
    const userStillThere = await prisma.user.findUnique({
      where: { id: user.id },
    });
    expect(userStillThere).not.toBeNull();
  });
});

describe("Admin OWNER singleton invariant (users_admin_role_owner_unique)", () => {
  // The OWNER invariant lives on `users.admin_role` via the partial unique
  // index `users_admin_role_owner_unique`.
  it("permits at most one OWNER row via the partial unique index", async () => {
    const prisma = getTestPrisma();

    await prisma.user.create({
      data: {
        email: uniqueEmail("admin-1"),
        name: "Owner One",
        role: "admin",
        adminRole: "OWNER",
      },
    });

    await expect(
      prisma.user.create({
        data: {
          email: uniqueEmail("admin-2"),
          name: "Owner Two",
          role: "admin",
          adminRole: "OWNER",
        },
      }),
    ).rejects.toThrow(/Unique constraint|P2002|users_admin_role_owner/);
  });

  it("still allows multiple non-OWNER admins", async () => {
    const prisma = getTestPrisma();

    await prisma.user.create({
      data: {
        email: uniqueEmail("admin-owner"),
        name: "Owner",
        role: "admin",
        adminRole: "OWNER",
      },
    });
    await prisma.user.create({
      data: {
        email: uniqueEmail("admin-a"),
        name: "Support A",
        role: "admin",
        adminRole: "SUPPORT",
      },
    });
    await prisma.user.create({
      data: {
        email: uniqueEmail("admin-b"),
        name: "Support B",
        role: "admin",
        adminRole: "SUPPORT",
      },
    });

    const supports = await prisma.user.count({
      where: { role: "admin", adminRole: "SUPPORT" },
    });
    expect(supports).toBe(2);
  });

  // ──────────────────────────────────────────────────────────────────────
  // C3 — exhaustive cases for the OWNER partial unique index
  // ──────────────────────────────────────────────────────────────────────

  it("[C3] UPDATE-to-OWNER on a second admin is rejected (P2002)", async () => {
    // The original test only covers INSERT. The partial unique index must
    // also gate UPDATEs that promote a second user to OWNER.
    const prisma = getTestPrisma();

    await prisma.user.create({
      data: {
        email: uniqueEmail("c3-owner-existing"),
        name: "Existing Owner",
        role: "admin",
        adminRole: "OWNER",
      },
    });

    const userB = await prisma.user.create({
      data: {
        email: uniqueEmail("c3-admin-promote"),
        name: "Will-Be-Owner",
        role: "admin",
        adminRole: "ADMIN",
      },
    });

    await expect(
      prisma.user.update({
        where: { id: userB.id },
        data: { adminRole: "OWNER" },
      }),
    ).rejects.toThrow(/Unique constraint|P2002|users_admin_role_owner/);

    // The index is partial WHERE admin_role = 'OWNER'; the failing UPDATE
    // must NOT have changed userB's adminRole.
    const reread = await prisma.user.findUnique({ where: { id: userB.id } });
    expect(reread?.adminRole).toBe("ADMIN");
  });

  it("[C3] index allows multiple ADMIN/SUPPORT/SUPER_ADMIN admins to coexist", async () => {
    // The partial WHERE clause genuinely restricts to OWNER only — non-OWNER
    // admin_role values share no constraint surface.
    const prisma = getTestPrisma();

    await prisma.user.create({
      data: {
        email: uniqueEmail("c3-admin-1"),
        role: "admin",
        adminRole: "ADMIN",
      },
    });
    await prisma.user.create({
      data: {
        email: uniqueEmail("c3-admin-2"),
        role: "admin",
        adminRole: "ADMIN",
      },
    });
    await prisma.user.create({
      data: {
        email: uniqueEmail("c3-support-1"),
        role: "admin",
        adminRole: "SUPPORT",
      },
    });
    await prisma.user.create({
      data: {
        email: uniqueEmail("c3-support-2"),
        role: "admin",
        adminRole: "SUPPORT",
      },
    });

    const admins = await prisma.user.count({
      where: { role: "admin", adminRole: "ADMIN" },
    });
    const supports = await prisma.user.count({
      where: { role: "admin", adminRole: "SUPPORT" },
    });
    expect(admins).toBeGreaterThanOrEqual(2);
    expect(supports).toBeGreaterThanOrEqual(2);
  });

  it("[C3] index ignores adminRole=NULL: many regular users with NULL adminRole coexist", async () => {
    // The partial WHERE excludes NULL — every regular `role="user"` row
    // has adminRole=NULL and there can be millions of them.
    const prisma = getTestPrisma();

    for (let i = 0; i < 5; i++) {
      await prisma.user.create({
        data: {
          email: uniqueEmail(`c3-null-${i}`),
          name: `Regular User ${i}`,
          // adminRole defaults to null — explicitly pass null too for clarity
          adminRole: null,
        },
      });
    }

    const nullAdmins = await prisma.user.count({
      where: { adminRole: null },
    });
    expect(nullAdmins).toBeGreaterThanOrEqual(5);
  });

  it("[C3] DELETE existing OWNER then CREATE new OWNER: succeeds (no leftover unique violation)", async () => {
    // The partial index entry is removed when the OWNER row is deleted, so
    // the next OWNER creation must succeed without a conflict.
    const prisma = getTestPrisma();

    const original = await prisma.user.create({
      data: {
        email: uniqueEmail("c3-owner-original"),
        name: "Original Owner",
        role: "admin",
        adminRole: "OWNER",
      },
    });

    await prisma.user.delete({ where: { id: original.id } });

    const replacement = await prisma.user.create({
      data: {
        email: uniqueEmail("c3-owner-replacement"),
        name: "Replacement Owner",
        role: "admin",
        adminRole: "OWNER",
      },
    });

    expect(replacement.adminRole).toBe("OWNER");
  });

  it("[C3] demote existing OWNER → promote another: succeeds (index repopulated)", async () => {
    // Realistic operator workflow: founder leaves, demote them to ADMIN
    // (releases the index entry) then promote their successor to OWNER.
    const prisma = getTestPrisma();

    const founder = await prisma.user.create({
      data: {
        email: uniqueEmail("c3-founder"),
        role: "admin",
        adminRole: "OWNER",
      },
    });
    const successor = await prisma.user.create({
      data: {
        email: uniqueEmail("c3-successor"),
        role: "admin",
        adminRole: "ADMIN",
      },
    });

    // Demote → frees the OWNER slot.
    await prisma.user.update({
      where: { id: founder.id },
      data: { adminRole: "ADMIN" },
    });

    // Now this UPDATE must succeed.
    const promoted = await prisma.user.update({
      where: { id: successor.id },
      data: { adminRole: "OWNER" },
    });
    expect(promoted.adminRole).toBe("OWNER");

    const founderAfter = await prisma.user.findUnique({
      where: { id: founder.id },
    });
    expect(founderAfter?.adminRole).toBe("ADMIN");
  });

  it("[C3] migration idempotency: re-creating the index is a no-op (IF NOT EXISTS)", async () => {
    // Run the same DDL the migration ships with. The IF NOT EXISTS guard
    // means a second apply on an already-migrated DB is a clean no-op.
    const prisma = getTestPrisma();

    // The first call is a no-op because the migration already ran during
    // test setup. The second call confirms the IF NOT EXISTS guard.
    await prisma.$executeRawUnsafe(
      `CREATE UNIQUE INDEX IF NOT EXISTS "users_admin_role_owner_unique"
         ON "users" ("admin_role")
         WHERE "admin_role" = 'OWNER'`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE UNIQUE INDEX IF NOT EXISTS "users_admin_role_owner_unique"
         ON "users" ("admin_role")
         WHERE "admin_role" = 'OWNER'`,
    );

    // Sanity: the index actually still exists post double-apply.
    const rows = await prisma.$queryRawUnsafe<{ indexname: string }[]>(
      `SELECT indexname FROM pg_indexes
        WHERE schemaname='public'
          AND indexname='users_admin_role_owner_unique'`,
    );
    expect(rows).toHaveLength(1);
  });
});
