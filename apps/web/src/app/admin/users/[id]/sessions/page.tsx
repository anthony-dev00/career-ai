import { notFound, redirect } from "next/navigation";

import {
  SessionsTable,
  type SessionRow,
} from "@/components/admin/users/SessionsTable";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  AdminPage,
  AdminPageHeader,
  AdminPageSection,
} from "@/components/admin/layout/AdminPage";
import { hasPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function UserSessionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  // Permission gate at the page level so unauthorised admins see a redirect
  // instead of the empty/error UI from the API. RBAC state lives on the
  // unified User table.
  const adminUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, adminRole: true, status: true },
  });

  if (
    !adminUser ||
    adminUser.role !== "admin" ||
    !adminUser.adminRole ||
    adminUser.status !== "ACTIVE" ||
    !hasPermission(adminUser.adminRole, PERMISSIONS.USERS_MANAGE_SESSIONS)
  ) {
    redirect("/admin");
  }

  const { id: userId } = await params;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true },
  });

  if (!user) {
    notFound();
  }

  const userName = user.name ?? user.email ?? "User";

  // `users.manage_sessions` is global today — see RBAC matrix in
  // apps/web/src/lib/admin/rbac/permissions.ts. If a future Phase scopes this
  // permission to an org, also filter sessions by the admin's reachable userIds.
  const rawSessions = await prisma.session.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      expiresAt: true,
      activeOrganizationId: true,
    },
  });

  const sessions: SessionRow[] = rawSessions.map((s) => ({
    id: s.id,
    ipAddress: s.ipAddress,
    userAgent: s.userAgent,
    createdAt: s.createdAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
    activeOrganizationId: s.activeOrganizationId,
  }));

  return (
    <AdminPage>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/admin">Admin</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="/admin/students">Users</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{userName}</BreadcrumbPage>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Sessions</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <AdminPageHeader
        title={`Active Sessions for ${userName}`}
        description="Each row is an active better-auth session. Revoking signs the user out of that device on their next request."
      />

      <AdminPageSection>
        <SessionsTable
          userId={user.id}
          userName={userName}
          sessions={sessions}
        />
      </AdminPageSection>
    </AdminPage>
  );
}
