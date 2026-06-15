import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ScimPanel } from "@/components/admin/sso/ScimPanel";

/**
 * Org-admin SCIM management.
 *
 * The page lists every SsoConfig in the org plus any existing SCIM provider
 * connections from the `@better-auth/scim` plugin's `ScimProvider` table.
 * The client component calls `/api/auth/scim/*` directly to mint, rotate,
 * and delete tokens.
 *
 * Auth gating (session existence + ORG_ADMIN role) is handled by the
 * route-group layout in `../layout.tsx`.
 */
export default async function OrgSsoScimPage() {
  const session = await getSessionFromCookies("user");
  const organizationId = session?.user?.organizationId;
  if (!organizationId) redirect("/dashboard?reason=org_admin_required");

  const configs = await prisma.ssoConfig.findMany({
    where: { organizationId },
    select: {
      id: true,
      provider: true,
    },
  });

  const connections = await prisma.scimProvider.findMany({
    where: { organizationId },
    select: {
      id: true,
      providerId: true,
      organizationId: true,
    },
  });

  return (
    <ScimPanel
      organizationId={organizationId}
      configs={configs}
      connections={connections}
    />
  );
}
