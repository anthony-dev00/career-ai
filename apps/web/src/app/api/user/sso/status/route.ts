import { NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getSsoAccountProviderIds } from "@/lib/sso/account-provider-ids";

export async function GET() {
  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, activeOrganizationId: true },
    });

    if (!user?.activeOrganizationId) {
      return NextResponse.json({
        ssoEnabled: false,
        enforceSSO: false,
        hasLinkedIdentity: false,
        configs: [],
        identities: [],
      });
    }

    // SsoConfig must be fetched FIRST — the ``SsoIdentity`` query below scopes
    // its ``provider`` filter to providers configured for the active org.
    // Without that scoping, ``hasLinkedIdentity`` collapses to "user has any
    // SSO identity anywhere": a user with a stale Microsoft identity linked
    // for a prior org would read ``hasLinkedIdentity: true`` here even when
    // the active org only configures Google, producing misleading
    // "already linked" state in the settings UI (and satisfying SSO
    // enforcement gates they shouldn't pass). Same class of bug fixed in
    // the dashboard layout — keep the two endpoints in lockstep so client
    // components reading either source see consistent, active-org-scoped
    // linkage state.
    //
    // Cost: one serialized round-trip instead of two parallel. Acceptable
    // for a status endpoint — correctness over microseconds.
    const configs = await prisma.ssoConfig.findMany({
      where: {
        organizationId: user.activeOrganizationId,
        enabled: true,
      },
      select: {
        id: true,
        provider: true,
        enforceSSO: true,
        passwordFallback: true,
      },
    });

    // ``provider: { in: [] }`` returns zero rows — semantically correct when
    // no providers are configured (no provider can make an identity count as
    // "linked for this org"). The UI already guards on ``ssoEnabled`` before
    // interpreting ``hasLinkedIdentity``, so the empty-result branch is
    // moot in practice but keeps the predicate honest rather than leaking
    // cross-org identities through.
    const [identities, accounts] = await Promise.all([
      prisma.ssoIdentity.findMany({
        where: {
          userId,
          provider: { in: configs.map((c) => c.provider) },
        },
        select: {
          id: true,
          provider: true,
          email: true,
          linkedAt: true,
          lastLoginAt: true,
        },
      }),
      prisma.account.findMany({
        where: {
          userId,
          providerId: { in: getSsoAccountProviderIds(configs) },
        },
        select: { id: true },
      }),
    ]);

    const ssoEnabled = configs.length > 0;
    const enforceSSO = configs.some((c) => c.enforceSSO);
    const hasLinkedIdentity = identities.length > 0 || accounts.length > 0;

    return NextResponse.json({
      ssoEnabled,
      enforceSSO,
      hasLinkedIdentity,
      configs: configs.map((c) => ({
        id: c.id,
        provider: c.provider,
      })),
      identities: identities.map((i) => ({
        id: i.id,
        provider: i.provider,
        email: i.email,
        linkedAt: i.linkedAt,
        lastLoginAt: i.lastLoginAt,
      })),
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to check SSO status",
      logTag: "[user/sso/status][GET]",
    });
  }
}
