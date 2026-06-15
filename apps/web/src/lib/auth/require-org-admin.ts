import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Thrown when a request lacks ORG_ADMIN privileges for the active organization.
 *
 * The route handler is expected to map this to a 403 response — see
 * `apps/web/src/lib/server/api-errors.ts`, which translates `FORBIDDEN`
 * to status 403.
 */
export class OrgAdminRequiredError extends Error {
  status = 403;
  constructor(message = "FORBIDDEN") {
    super(message);
    this.name = "OrgAdminRequiredError";
  }
}

export type OrgAdminContext = {
  userId: string;
  organizationId: string;
};

/**
 * Require the caller to be an ACTIVE ORG_ADMIN of their session's organization.
 *
 * The JWT's `organizationRole` claim is informational — we always re-check
 * against the DB so a stale token can't grant access after a role change.
 * The returned `organizationId` is force-scoped from the session; route
 * handlers MUST use this value rather than any orgId in the request URL
 * or body.
 *
 * Throws `OrgAdminRequiredError` (status 403) if:
 * - There is no session
 * - The session has no active organization
 * - The user is not an ACTIVE OrganizationMember with role ORG_ADMIN
 */
export async function requireOrgAdmin(): Promise<OrgAdminContext> {
  const session = await getSessionFromCookies("user");
  if (!session?.user?.id) {
    throw new OrgAdminRequiredError();
  }

  const organizationId = session.user.organizationId;
  if (!organizationId) {
    throw new OrgAdminRequiredError();
  }

  const member = await prisma.organizationMember.findFirst({
    where: {
      organizationId,
      userId: session.user.id,
      status: "ACTIVE",
    },
    select: { role: true },
  });

  if (!member || member.role !== "ORG_ADMIN") {
    throw new OrgAdminRequiredError();
  }

  return {
    userId: session.user.id,
    organizationId,
  };
}
