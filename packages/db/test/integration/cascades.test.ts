/**
 * Verifies the FK cascade rules we rely on in the schema.
 *
 * These are easy to break when adding a new model — `prisma migrate dev` will
 * happily accept `onDelete: Restrict` even when the application code expects
 * a cascade, and the only place the mistake will surface in production is the
 * first time someone deletes a user or org. These tests make that regression
 * loud at PR time instead.
 */
import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { getTestPrisma } from "../../../test-utils/src/index.js";

function uniqueEmail(tag: string): string {
  return `cascade-${tag}-${randomUUID()}@test.example`;
}

describe("UserProfile cascade on User delete", () => {
  it("removes the profile row when the owning user is deleted", async () => {
    const prisma = getTestPrisma();

    const user = await prisma.user.create({
      data: {
        email: uniqueEmail("profile"),
        profile: {
          create: {
            phone: "+1-555-0000",
            timezone: "UTC",
          },
        },
      },
      include: { profile: true },
    });

    expect(user.profile).not.toBeNull();
    const profileId = user.profile!.id;

    await prisma.user.delete({ where: { id: user.id } });

    const orphan = await prisma.userProfile.findUnique({
      where: { id: profileId },
    });
    expect(orphan).toBeNull();
  });
});

describe("PasswordResetToken cascade on User delete", () => {
  it("removes reset tokens when the user is deleted", async () => {
    const prisma = getTestPrisma();

    // Create user + token atomically via a nested write. Two sequential
    // top-level `.create()` calls go through the pg adapter's connection
    // pool and, on slow CI runners, the token INSERT can race against the
    // user commit becoming visible on a different pooled connection —
    // surfacing as a spurious FK violation. Nested writes are compiled
    // into a single transaction on one connection, so the FK check always
    // sees the freshly-committed user row.
    const user = await prisma.user.create({
      data: {
        email: uniqueEmail("reset"),
        passwordResetTokens: {
          create: {
            tokenHash: `hash-${randomUUID()}`,
            expiresAt: new Date(Date.now() + 60_000),
          },
        },
      },
    });

    const before = await prisma.passwordResetToken.count({
      where: { userId: user.id },
    });
    expect(before).toBe(1);

    await prisma.user.delete({ where: { id: user.id } });

    const after = await prisma.passwordResetToken.count({
      where: { userId: user.id },
    });
    expect(after).toBe(0);
  });
});
