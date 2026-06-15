import { redirect } from "next/navigation";
import { QueryClient, dehydrate } from "@tanstack/react-query";

import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { AdminHydrationBoundary } from "@/components/admin/providers/AdminHydrationBoundary";
import { getSessionFromCookies } from "@/lib/auth";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { requireAdminContext, isOrgScoped } from "@/lib/admin/rbac";
import { getDashboardSummary } from "@/lib/admin/dashboard";

export default async function AdminDashboardPage() {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const context = await requireAdminContext();
  const queryClient = new QueryClient();

  // CONTENT_MANAGER gets a different response shape — let TanStack Query fetch client-side.
  if (context.role !== "CONTENT_MANAGER") {
    const initialSummary = await getDashboardSummary(
      isOrgScoped(context.role) ? context.assignedOrganizationIds : undefined,
    );
    queryClient.setQueryData(adminQueryKeys.dashboard.summary(), initialSummary);
  }

  return (
    <AdminHydrationBoundary state={dehydrate(queryClient)}>
      <AdminDashboardClient />
    </AdminHydrationBoundary>
  );
}
