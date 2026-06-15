"use client";

import { createContext, useContext } from "react";
import type { AdminRole } from "@thorneai/db";
import type { AdminPermission } from "@/lib/admin/rbac";

interface AdminRbacContextValue {
  role: AdminRole;
  permissions: AdminPermission[];
  assignedOrganizationIds: string[];
}

const AdminRbacContext = createContext<AdminRbacContextValue | null>(null);

export function AdminRbacProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: AdminRbacContextValue;
}) {
  return (
    <AdminRbacContext.Provider value={value}>
      {children}
    </AdminRbacContext.Provider>
  );
}

/**
 * Reads the admin RBAC context.
 *
 * Returns ``null`` instead of throwing when no provider is mounted. This
 * matters during three real prod races:
 *
 *   1. Logged-in admin's session expires while the tab is open. The next
 *      navigation re-renders the layout's "no rbac" branch (no provider),
 *      but Next's router may already have prefetched an admin page that
 *      called this hook. Throwing here crashed the whole admin tab; the
 *      caller's null-handle now lets the layout's redirect to
 *      ``/admin/login`` complete cleanly.
 *
 *   2. Stale browser tab opened pre-deploy. Old client bundle still has
 *      the admin dashboard component mounted; new server sends the
 *      no-rbac branch. Same race shape.
 *
 *   3. Mid-deploy soft refresh where server + client briefly disagree
 *      about whether the user is admin.
 *
 * Callers MUST early-return (or render a safe fallback) when this returns
 * ``null`` — the rendered output will be replaced by the redirect anyway,
 * so a blank/empty render is fine.
 */
export function useAdminRbac(): AdminRbacContextValue | null {
  return useContext(AdminRbacContext);
}
