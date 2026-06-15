import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { getAdminPermissions, PERMISSIONS } from "@/lib/admin/rbac";
import { AccessDenied } from "@/components/admin/AccessDenied";
import {
  AdminPage,
  AdminPageHeader,
} from "@/components/admin/layout/AdminPage";
import { AdminAuditLogsClient } from "./AdminAuditLogsClient";

/**
 * Thorne `/admin` audit-log feed.
 *
 * Reads from `AdminAuditLog` via `/api/admin/audit-logs`, which Phase 5
 * updated to return humanized columns (actorName, actorEmail, summary,
 * actionLabel, etc.). Gated behind the standard `AUDIT_VIEW` permission.
 */
export default async function AdminAuditLogsPage() {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const adminPerms = await getAdminPermissions(session);
  if (!adminPerms) {
    return <AccessDenied />;
  }
  if (!adminPerms.permissions.includes(PERMISSIONS.AUDIT_VIEW)) {
    return <AccessDenied />;
  }

  return (
    <AdminPage>
      <AdminPageHeader
        title="Audit logs"
        description="Platform-staff actions across all organizations, most recent first."
      />
      <AdminAuditLogsClient />
    </AdminPage>
  );
}
