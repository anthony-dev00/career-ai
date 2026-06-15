import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getMemberRole } from "@/lib/curriculum/helpers";
import { SsoTabNav } from "@/components/admin/sso/SsoTabNav";

/**
 * Route group layout for org-admin self-serve SSO setup.
 *
 * Gates every nested page on the caller being an ACTIVE OrganizationMember
 * with role ORG_ADMIN of their session's active organization. Workspace
 * admins (User.role === "admin") use `/admin/organizations/[id]/sso` instead.
 */
export default async function OrgAdminSsoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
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
      <div className="mb-4">
        <h1 className="text-2xl font-bold">SSO Settings</h1>
        <p className="text-sm text-muted-foreground">{org.name}</p>
      </div>
      <SsoTabNav
        organizationId={organizationId}
        linkBasePath="/organization/sso"
      />
      {children}
    </main>
  );
}
