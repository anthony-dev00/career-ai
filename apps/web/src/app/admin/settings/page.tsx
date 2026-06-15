import { redirect } from "next/navigation";
import { QueryClient, dehydrate } from "@tanstack/react-query";

import { getSessionFromCookies } from "@/lib/auth";
import { getAdminPermissions, PERMISSIONS, hasPermission } from "@/lib/admin/rbac";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { prisma } from "@/lib/prisma";
import { AdminHydrationBoundary } from "@/components/admin/providers/AdminHydrationBoundary";
import { AdminListClient } from "@/components/admin/settings/AdminListClient";
import {
  AdminPage,
  AdminPageHeader,
} from "@/components/admin/layout/AdminPage";

export default async function SettingsPage() {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const rbac = await getAdminPermissions(session);
  if (!rbac) {
    redirect("/admin/login");
  }

  if (!hasPermission(rbac.role, PERMISSIONS.ADMIN_VIEW)) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <p className="text-lg font-medium text-foreground">Access Denied</p>
        <p className="mt-1 text-sm text-muted-foreground">
          You don&apos;t have permission to view this page.
        </p>
      </div>
    );
  }

  // Admins live on the unified User table — `role="admin"` is the marker
  // (set by better-auth's admin plugin), `adminRole` is the fine-grained
  // sub-taxonomy (OWNER/ADMIN/CONTENT_MANAGER/...).
  const admins = await prisma.user.findMany({
    where: { role: "admin", adminRole: { not: null } },
    select: {
      id: true,
      name: true,
      email: true,
      adminRole: true,
      status: true,
      createdAt: true,
      _count: { select: { organizationAssignments: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const adminsData = admins.map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    role: a.adminRole as string,
    status: a.status,
    assignedOrgCount: a._count.organizationAssignments,
    createdAt: a.createdAt.toISOString(),
  }));

  const queryClient = new QueryClient();
  queryClient.setQueryData(adminQueryKeys.admins.list(), { data: adminsData });

  const canEdit = hasPermission(rbac.role, PERMISSIONS.ADMIN_INVITE);

  return (
    <AdminHydrationBoundary state={dehydrate(queryClient)}>
      <AdminPage>
        <AdminPageHeader
          title="Settings"
          description="Manage admin team members and review the platform audit log."
        />
        <AdminListClient
          currentAdminId={session.user.id}
          canEdit={canEdit}
        />
      </AdminPage>
    </AdminHydrationBoundary>
  );
}
