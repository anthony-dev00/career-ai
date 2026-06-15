import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getMemberRole } from "@/lib/curriculum/helpers";
import { AuditPageClient } from "./AuditPageClient";

/**
 * Org-admin unified audit feed.
 *
 * Reads from the `OrganizationAuditLog` table via `/api/organization/audit`,
 * which scopes results to the caller's session organization. Requires the
 * caller to be an ACTIVE OrganizationMember with role `ORG_ADMIN`.
 */
export default async function OrgAuditPage() {
  const session = await getSessionFromCookies("user");
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const organizationId = session.user.organizationId;
  if (!organizationId) {
    redirect("/dashboard?reason=org_admin_required");
  }

  const role = await getMemberRole(session.user.id, organizationId);
  if (role !== "ORG_ADMIN") {
    redirect("/dashboard?reason=org_admin_required");
  }

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true },
  });
  if (!org) {
    redirect("/dashboard?reason=org_admin_required");
  }

  return (
    <main className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Audit logs</h1>
        <p className="text-sm text-muted-foreground">
          All activity in {org.name}, with the most recent first.
        </p>
      </div>
      <AuditPageClient />
    </main>
  );
}
