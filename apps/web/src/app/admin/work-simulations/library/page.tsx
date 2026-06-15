import { redirect } from "next/navigation";
import { QueryClient, dehydrate } from "@tanstack/react-query";

import { getSessionFromCookies } from "@/lib/auth";
import { getAdminPermissions, PERMISSIONS } from "@/lib/admin/rbac";
import { AccessDenied } from "@/components/admin/AccessDenied";
import {
  getAdminWorkSimulationCatalog,
  getAdminWorkSimulationOptions,
} from "@/lib/admin/work-simulations";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { WorkSimulationsAdminPageClient } from "@/components/admin/work-simulations/WorkSimulationsAdminPageClient";
import { AdminHydrationBoundary } from "@/components/admin/providers/AdminHydrationBoundary";
import { CAREER_CLUSTERS, CAREER_CLUSTER_ROLES } from "@/types/simulations/data";

function readSingle(
  source: Record<string, string | string[] | undefined>,
  key: string,
) {
  const value = source[key];
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

function readMany(
  source: Record<string, string | string[] | undefined>,
  key: string,
) {
  const value = source[key];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value;
  return [];
}

export default async function AdminWorkSimulationsLibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const adminPerms = await getAdminPermissions(session);
  if (!adminPerms?.permissions.includes(PERMISSIONS.SIMULATION_VIEW)) {
    return <AccessDenied />;
  }

  const incomingParams = await searchParams;
  const querySearch = readSingle(incomingParams, "search");
  const queryPage = Number(readSingle(incomingParams, "page") ?? "1");
  const queryPageSize = Number(readSingle(incomingParams, "pageSize") ?? "50");
  const queryClusters = [
    ...readMany(incomingParams, "clusters[]"),
    ...readMany(incomingParams, "clusters"),
  ].filter(Boolean);
  const queryRoles = [...readMany(incomingParams, "roles[]"), ...readMany(incomingParams, "roles")].filter(Boolean);
  const clusterSet = new Set(CAREER_CLUSTERS);
  const normalizedClusters = queryClusters.filter((cluster) => clusterSet.has(cluster));
  const roleSet = new Set(
    (normalizedClusters.length > 0 ? normalizedClusters : CAREER_CLUSTERS).flatMap(
      (cluster) => CAREER_CLUSTER_ROLES[cluster] ?? [],
    ),
  );
  const normalizedRoles = queryRoles.filter((role) => roleSet.has(role));

  const [initialCatalog, initialOptions] = await Promise.all([
    getAdminWorkSimulationCatalog({
      search: querySearch,
      clusters: normalizedClusters.length > 0 ? normalizedClusters : undefined,
      roles: normalizedRoles.length > 0 ? normalizedRoles : undefined,
      page: Number.isFinite(queryPage) && queryPage > 0 ? queryPage : 1,
      pageSize:
        Number.isFinite(queryPageSize) && queryPageSize > 0
          ? queryPageSize
          : 50,
    }),
    getAdminWorkSimulationOptions({
      clusters: normalizedClusters.length > 0 ? normalizedClusters : undefined,
    }),
  ]);

  const initialFilters = {
    search: querySearch ?? "",
    clusters:
      normalizedClusters.length > 0 ? normalizedClusters : initialOptions.clusters,
    roles: normalizedRoles.length > 0 ? normalizedRoles : initialOptions.roles,
    page: Number.isFinite(queryPage) && queryPage > 0 ? queryPage : 1,
    pageSize:
      Number.isFinite(queryPageSize) && queryPageSize > 0 ? queryPageSize : 50,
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
        mode="library"
      />
    </AdminHydrationBoundary>
  );
}
