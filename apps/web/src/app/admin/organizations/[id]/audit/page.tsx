import { notFound, redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import {
  canAccessOrganization,
  getAdminPermissions,
  PERMISSIONS,
} from "@/lib/admin/rbac";
import { AccessDenied } from "@/components/admin/AccessDenied";
import {
  AdminPage,
  AdminPageHeader,
} from "@/components/admin/layout/AdminPage";
import { prisma } from "@/lib/prisma";
import { OrgAuditViewClient } from "./OrgAuditViewClient";

/**
 * Thorne staff "view as org" page.
 *
 * Renders a tenant org's INTERNAL audit feed (the org-internal
 * `OrganizationAuditLog`). Gated behind `AUDIT_VIEW_ORG_INTERNAL`, which
 * Phase 5 grants only to OWNER. Every backend read self-audits in
 * `AdminAuditLog` and cross-posts `ORG_AUDIT_VIEWED_BY_PLATFORM` to the
 * org's own feed under one correlationId.
 */
export default async function AdminOrgAuditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const { id } = await params;

  const adminPerms = await getAdminPermissions(session);
  if (!adminPerms) {
    return <AccessDenied />;
  }
  if (!adminPerms.permissions.includes(PERMISSIONS.AUDIT_VIEW_ORG_INTERNAL)) {
    return <AccessDenied />;
  }
  if (!canAccessOrganization(adminPerms.role, id, adminPerms.assignedOrganizationIds)) {
    return <AccessDenied />;
  }

  const org = await prisma.organization.findUnique({
    where: { id },
    select: { id: true, name: true },
  });
  if (!org) {
    notFound();
  }

  return (
    <AdminPage>
      <AdminPageHeader
        title={
          <>
            Audit log for {org.name}{" "}
            <span className="text-base font-normal text-muted-foreground">
              (support view)
            </span>
          </>
        }
        description="The organization's internal audit feed."
      />

      <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <span className="font-semibold">Heads up:</span> every access to this
        page is recorded in the org&apos;s own audit feed
        (<span className="font-mono text-xs">ORG_AUDIT_VIEWED_BY_PLATFORM</span>).
      </div>

      <OrgAuditViewClient organizationId={id} />
    </AdminPage>
  );
}
