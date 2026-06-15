import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SsoOverview } from "@/components/admin/sso/SsoOverview";

// Auth gating (session existence + ORG_ADMIN role) is handled by the
// route-group layout in `../layout.tsx`. By the time this page renders,
// the layout has redirected away any non-ORG_ADMIN caller, so we only
// need the active organization id here.
export default async function OrgSsoOverviewPage() {
  const session = await getSessionFromCookies("user");
  const organizationId = session?.user?.organizationId;
  if (!organizationId) redirect("/dashboard?reason=org_admin_required");

  const configs = await prisma.ssoConfig.findMany({
    where: { organizationId },
    include: {
      domainLinks: {
        select: { id: true, domain: true, verificationStatus: true },
      },
      certificates: {
        where: { rotatedAt: null },
        select: { id: true, expiresAt: true, isPrimary: true },
        orderBy: { expiresAt: "asc" },
      },
      _count: {
        select: {
          roleMappings: true,
          certificates: { where: { rotatedAt: null } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // SCIM provider connections live in @better-auth/scim's ScimProvider table.
  const scimByProvider = await prisma.scimProvider.findMany({
    where: { organizationId },
    select: { providerId: true },
  });
  const scimProviderIds = new Set(scimByProvider.map((p) => p.providerId));

  const configsWithScim = configs.map((c) => ({
    ...c,
    hasScimProvider: scimProviderIds.has(c.id),
  }));

  return (
    <SsoOverview
      organizationId={organizationId}
      configs={configsWithScim}
      linkBasePath="/organization/sso"
    />
  );
}
