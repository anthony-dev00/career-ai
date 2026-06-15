import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SsoAuditPageClient } from "./SsoAuditPageClient";

// Auth gating (session existence + ORG_ADMIN role) is handled by the
// route-group layout in `../layout.tsx`.
export default async function OrgSsoAuditPage() {
  const session = await getSessionFromCookies("user");
  const organizationId = session?.user?.organizationId;
  if (!organizationId) redirect("/dashboard?reason=org_admin_required");

  // Show the break-glass banner for transparency, but the controls live in
  // the workspace `/admin` SSO page — ORG_ADMINs only see when it is active.
  const breakGlassConfig = await prisma.ssoConfig.findFirst({
    where: {
      organizationId,
      breakGlassActiveUntil: { gt: new Date() },
    },
    select: { breakGlassActiveUntil: true },
  });

  return (
    <SsoAuditPageClient
      breakGlassActiveUntil={
        breakGlassConfig?.breakGlassActiveUntil?.toISOString() ?? null
      }
    />
  );
}
