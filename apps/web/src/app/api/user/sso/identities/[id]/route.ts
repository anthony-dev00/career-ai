import { NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: identityId } = await params;

    // Verify identity belongs to this user
    const identity = await prisma.ssoIdentity.findUnique({
      where: { id: identityId },
      select: { id: true, userId: true, provider: true },
    });

    if (!identity || identity.userId !== userId) {
      return NextResponse.json(
        { error: "SSO identity not found" },
        { status: 404 },
      );
    }

    // Safety check: user must have a Better Auth password credential to fall
    // back to.
    const passwordAccount = await prisma.account.findFirst({
      where: {
        userId,
        providerId: "credential",
        password: { not: null },
      },
      select: { id: true },
    });

    if (!passwordAccount) {
      return NextResponse.json(
        {
          error:
            "Cannot unlink SSO identity — you must set a password first so you can still sign in.",
        },
        { status: 403 },
      );
    }

    // D2: Safety check spans every org the user belongs to, not just the
    // currently active one. A user can be a member of multiple organizations
    // and may switch between them; if *any* of those orgs enforces SSO via the
    // identity being deleted, removing it would lock the user out of that org
    // on next session switch. The previous implementation checked only
    // `activeOrganizationId`, which let users delete identities required by
    // their non-active orgs.
    //
    // We exclude both non-ACTIVE memberships (INVITED / REMOVED) AND
    // suspended-but-ACTIVE memberships (the orthogonal `suspended` flag). A
    // suspended user cannot sign in to that org anyway, so blocking an unlink
    // on its behalf is over-conservative and frustrates legitimate cleanup.
    const memberships = await prisma.organizationMember.findMany({
      where: {
        userId,
        status: "ACTIVE",
        suspended: false,
      },
      select: { organizationId: true },
    });

    if (memberships.length > 0) {
      const orgIds = memberships.map((m) => m.organizationId);
      const enforcedConfigs = await prisma.ssoConfig.findMany({
        where: {
          organizationId: { in: orgIds },
          enabled: true,
          enforceSSO: true,
        },
        select: { provider: true },
      });

      if (enforcedConfigs.length > 0) {
        const enforcedProviders = new Set(enforcedConfigs.map((c) => c.provider));

        // Only block if the identity being deleted matches an enforced provider
        // for any org the user belongs to.
        if (enforcedProviders.has(identity.provider)) {
          const remainingCount = await prisma.ssoIdentity.count({
            where: {
              userId,
              provider: identity.provider,
              id: { not: identityId },
            },
          });

          if (remainingCount === 0) {
            return NextResponse.json(
              {
                error:
                  "Cannot unlink your only SSO identity — SSO is enforced by an organization you belong to.",
              },
              { status: 403 },
            );
          }
        }
      }
    }

    await prisma.ssoIdentity.delete({ where: { id: identityId } });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to unlink SSO identity",
      logTag: "[user/sso/identities][DELETE]",
    });
  }
}
