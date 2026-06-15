/**
 * Lightweight seed helpers for apps/auth integration tests.
 *
 * Most existing apps/auth integration tests build rows by hand using the
 * factories in `@thorneai/test-utils`. The audit-helper test suite only
 * needs a single shape — an actor user, an optional target user, and an
 * organization — so we wrap that pattern here once instead of inlining it
 * in every test that lands as part of the audit-logs rework.
 *
 * `resetTestDb` is a thin alias over `@thorneai/test-utils.resetDatabase`
 * so the audit-helper test reads naturally without leaking the package
 * boundary into every spec.
 */
import {
  prisma,
  type Organization,
  type User,
} from "@thorneai/db";
import {
  resetDatabase,
  createOrganization,
  createUser,
} from "@thorneai/test-utils";

export async function resetTestDb(): Promise<void> {
  await resetDatabase();
}

export interface SeedUserAndOrgOptions {
  actor?: { name?: string; email?: string };
  target?: { name?: string; email?: string };
  org?: { name?: string };
}

export interface SeededUserAndOrg {
  actor: User;
  target: User;
  org: Organization;
}

/**
 * Seeds an organization with two users — a designated actor and a
 * designated target. Both users have `activeOrganizationId` pointing at
 * the org so subsequent helpers can use them as session principals.
 */
export async function seedUserAndOrg(
  opts: SeedUserAndOrgOptions = {},
): Promise<SeededUserAndOrg> {
  const orgRow = createOrganization({
    name: opts.org?.name ?? "Test Organization",
  });
  const org = await prisma.organization.create({ data: orgRow });

  const actorRow = createUser({
    name: opts.actor?.name ?? "Test Actor",
    email: opts.actor?.email ?? `actor-${orgRow.id}@test.example`,
    activeOrganizationId: org.id,
  });
  const actor = await prisma.user.create({ data: actorRow });

  const targetRow = createUser({
    name: opts.target?.name ?? "Test Target",
    email: opts.target?.email ?? `target-${orgRow.id}@test.example`,
    activeOrganizationId: org.id,
  });
  const target = await prisma.user.create({ data: targetRow });

  return { actor, target, org };
}
