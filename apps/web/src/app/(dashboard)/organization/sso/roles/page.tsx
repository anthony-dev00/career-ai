import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RoleMappingList } from "@/components/admin/sso/RoleMappingList";

// Auth gating (session existence + ORG_ADMIN role) is handled by the
// route-group layout in `../layout.tsx`.
export default async function OrgSsoRoleMappingsPage() {
  const session = await getSessionFromCookies("user");
  const organizationId = session?.user?.organizationId;
  if (!organizationId) redirect("/dashboard?reason=org_admin_required");

  const configs = await prisma.ssoConfig.findMany({
    where: { organizationId },
    select: { id: true, provider: true },
  });

  const roleMappings = await prisma.ssoRoleMapping.findMany({
    where: { ssoConfig: { organizationId } },
    include: { ssoConfig: { select: { id: true, provider: true } } },
    orderBy: [{ priority: "desc" }, { id: "asc" }],
  });

  return (
    <RoleMappingList
      organizationId={organizationId}
      configs={configs}
      roleMappings={roleMappings}
      apiBasePath="/api/organization/sso"
    />
  );
}
