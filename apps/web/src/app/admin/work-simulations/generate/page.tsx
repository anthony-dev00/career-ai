import { redirect } from "next/navigation";
import { QueryClient, dehydrate } from "@tanstack/react-query";

import { getSessionFromCookies } from "@/lib/auth";
import {
  getAdminWorkSimulationCatalog,
  getAdminWorkSimulationOptions,
} from "@/lib/admin/work-simulations";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { WorkSimulationsAdminPageClient } from "@/components/admin/work-simulations/WorkSimulationsAdminPageClient";
import { AdminHydrationBoundary } from "@/components/admin/providers/AdminHydrationBoundary";

export default async function AdminWorkSimulationsGeneratePage() {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const [initialCatalog, initialOptions] = await Promise.all([
    getAdminWorkSimulationCatalog({
      page: 1,
      pageSize: 50,
    }),
    getAdminWorkSimulationOptions(),
  ]);

  const initialFilters = {
    search: "",
    clusters: initialOptions.clusters,
    roles: initialOptions.roles,
    page: 1,
    pageSize: 50,
  };

  const queryClient = new QueryClient();
  queryClient.setQueryData(
    adminQueryKeys.workSimulations.catalog({
      search: initialFilters.search,
      clusters: initialFilters.clusters.join(","),
      roles: initialFilters.roles.join(","),
      page: initialFilters.page,
      pageSize: initialFilters.pageSize,
    }),
    initialCatalog,
  );

  return (
    <AdminHydrationBoundary state={dehydrate(queryClient)}>
      <WorkSimulationsAdminPageClient
        initialCatalog={initialCatalog}
        initialOptions={initialOptions}
        initialFilters={initialFilters}
        mode="generate"
      />
    </AdminHydrationBoundary>
  );
}
