import { notFound, redirect } from "next/navigation";
import { QueryClient, dehydrate } from "@tanstack/react-query";

import { OrgDetailPage } from "@/components/admin/OrgDetailPage";
import { AdminHydrationBoundary } from "@/components/admin/providers/AdminHydrationBoundary";
import { getSessionFromCookies } from "@/lib/auth";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { getAdminOrganizationDetail } from "@/lib/admin/organizations";
import { getAdminPermissions, PERMISSIONS, canAccessOrganization } from "@/lib/admin/rbac";
import { AccessDenied } from "@/components/admin/AccessDenied";

export default async function OrganizationDetailPage({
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

  if (
    !adminPerms.permissions.includes(PERMISSIONS.ORG_VIEW) ||
    !canAccessOrganization(adminPerms.role, id, adminPerms.assignedOrganizationIds)
  ) {
    return <AccessDenied />;
  }

  const initialData = await getAdminOrganizationDetail(id);
  if (!initialData) {
    notFound();
  }

  const queryClient = new QueryClient();
  queryClient.setQueryData(adminQueryKeys.organizations.detail(id), initialData);

  const canViewMembers = adminPerms.permissions.includes(PERMISSIONS.STUDENT_VIEW);
  // Org-level invitation management (OrganizationInvitesPanel) is workspace-
  // admin scope when the role can edit the org. STUDENT_INVITE was removed
  // for FERPA — Thorne staff can no longer create individual student
  // invites — so we gate on ORG_EDIT (the same perm that lets the role
  // change other org settings).
  const canInviteMembers = adminPerms.permissions.includes(PERMISSIONS.ORG_EDIT);

  return (
    <AdminHydrationBoundary state={dehydrate(queryClient)}>
      <OrgDetailPage
        organizationId={id}
        initialData={initialData}
        canViewMembers={canViewMembers}
        canInviteMembers={canInviteMembers}
      />
    </AdminHydrationBoundary>
  );
}
