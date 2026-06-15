import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ProviderList } from "@/components/admin/sso/ProviderList";

// Auth gating (session existence + ORG_ADMIN role) is handled by the
// route-group layout in `../layout.tsx`.
export default async function OrgSsoProvidersPage() {
  const session = await getSessionFromCookies("user");
  const organizationId = session?.user?.organizationId;
  if (!organizationId) redirect("/dashboard?reason=org_admin_required");

  const configs = await prisma.ssoConfig.findMany({
    where: { organizationId },
    include: {
      certificates: {
        select: { id: true, fingerprint: true, isPrimary: true, expiresAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <ProviderList
      organizationId={organizationId}
      configs={configs}
      apiBasePath="/api/organization/sso"
    />
  );
}
