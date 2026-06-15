import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DomainList } from "@/components/admin/sso/DomainList";

// Auth gating (session existence + ORG_ADMIN role) is handled by the
// route-group layout in `../layout.tsx`.
export default async function OrgSsoDomainsPage() {
  const session = await getSessionFromCookies("user");
  const organizationId = session?.user?.organizationId;
  if (!organizationId) redirect("/dashboard?reason=org_admin_required");

  const domains = await prisma.ssoDomain.findMany({
    where: { organizationId },
    include: {
      ssoConfig: { select: { id: true, provider: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const configs = await prisma.ssoConfig.findMany({
    where: { organizationId },
    select: { id: true, provider: true },
  });

  return (
    <DomainList
      organizationId={organizationId}
      domains={domains}
      configs={configs}
      apiBasePath="/api/organization/sso"
    />
  );
}
