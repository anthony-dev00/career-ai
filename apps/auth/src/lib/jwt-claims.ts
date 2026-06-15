import { prisma } from "@thorneai/db";

type UserForJwt = {
  id: string;
  email: string;
  name: string | null;
  activeOrganizationId: string | null;
  role: string; // "user" or "admin" (better-auth admin plugin)
  /** Fine-grained admin sub-role (OWNER/ADMIN/SUPPORT/...). Null for non-admins. */
  adminRole: string | null;
};

/**
 * Build the custom claims for an RS256 access token.
 *
 * Contract:
 *   { sub, email, name, organizationId, organizationRole, isAdmin, adminRole }
 *
 * Consumers (apps/web middleware, service workers) should treat organizationId,
 * organizationRole, and adminRole as nullable. organizationId/Role are set only
 * when the user has an ACTIVE membership in the active organization.
 * adminRole is set only for users with `role="admin"` and a non-null adminRole
 * column — it powers the edge middleware's /admin path-prefix gate
 * (apps/web/src/middleware.ts) so the gate isn't a silent no-op.
 *
 * Active-org resolution: prefer `sessionActiveOrganizationId` (the value
 * better-auth's organization plugin writes to `Session.activeOrganizationId`
 * via the `/organization/set-active` endpoint) over `user.activeOrganizationId`
 * (the column on the User row) when both are set. This lets users switch
 * their active org per-session without mutating the canonical User row.
 *
 * The active-org value is ONLY surfaced in the JWT if the user has an ACTIVE
 * OrganizationMember row for that org. If activeOrganizationId points to an
 * org the user is not a member of (e.g., stale cookie after a role change,
 * or a crafted request), both `organizationId` and `organizationRole` are
 * returned as null — tenant isolation safety net.
 */
export async function buildJwtPayload(
  user: UserForJwt,
  sessionActiveOrganizationId?: string | null,
): Promise<Record<string, unknown>> {
  const activeOrganizationId =
    sessionActiveOrganizationId ?? user.activeOrganizationId;

  let organizationId: string | null = null;
  let organizationRole: string | null = null;
  // Per-org IDD flag — only emitted when role=STUDENT in the active org.
  // Defaults to false for non-students so consumers can branch unconditionally
  // without a presence check.
  let isIDD = false;

  if (activeOrganizationId) {
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: activeOrganizationId,
          userId: user.id,
        },
      },
      select: { role: true, status: true, isIDD: true },
    });
    if (membership?.status === "ACTIVE") {
      organizationId = activeOrganizationId;
      organizationRole = membership.role;
      if (membership.role === "STUDENT") {
        isIDD = membership.isIDD;
      }
    }
  }

  return {
    sub: user.id,
    email: user.email,
    name: user.name ?? null,
    organizationId,
    organizationRole,
    isIDD,
    // Case-insensitive comparison: tolerate legacy uppercase role values.
    isAdmin: user.role?.toLowerCase() === "admin",
    // Fine-grained admin sub-role for middleware path gating. Only emitted
    // for users where the `admin` plugin role AND the adminRole column are
    // both set — non-admins always get null.
    adminRole:
      user.role?.toLowerCase() === "admin" ? (user.adminRole ?? null) : null,
  };
}
