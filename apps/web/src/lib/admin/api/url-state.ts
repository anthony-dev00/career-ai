export type OrganizationListUrlState = {
  search: string;
  page: number;
  pageSize: number;
  sortBy: "name" | "createdAt" | "updatedAt" | "tokensMonthly";
  sortDir: "asc" | "desc";
};

export function buildOrganizationListSearchParams(
  input: OrganizationListUrlState,
) {
  const params = new URLSearchParams();
  if (input.search.trim()) {
    params.set("search", input.search.trim());
  }
  params.set("page", String(input.page));
  params.set("pageSize", String(input.pageSize));
  params.set("sortBy", input.sortBy);
  params.set("sortDir", input.sortDir);
  return params;
}

export type WorkSimulationCatalogUrlState = {
  search: string;
  clusters: string[];
  roles: string[];
  page: number;
  pageSize: number;
};

export function buildWorkSimulationCatalogSearchParams(
  input: WorkSimulationCatalogUrlState,
) {
  const query = new URLSearchParams();
  if (input.search.trim()) query.set("search", input.search.trim());
  input.clusters.forEach((cluster) => query.append("clusters[]", cluster));
  input.roles.forEach((role) => query.append("roles[]", role));
  query.set("page", String(input.page));
  query.set("pageSize", String(input.pageSize));
  return query;
}

export function buildWorkSimulationCatalogRouteSearchParams(input: {
  search: string;
  clusters: string[];
  roles: string[];
  allClusters: string[];
  allRoles: string[];
  page: number;
  pageSize: number;
  defaultPage?: number;
  defaultPageSize?: number;
}) {
  const query = new URLSearchParams();
  const search = input.search.trim();
  const defaultPage = input.defaultPage ?? 1;
  const defaultPageSize = input.defaultPageSize ?? 50;

  if (search) query.set("search", search);

  const allClusterSet = new Set(input.allClusters);
  const normalizedClusters = input.clusters.filter((cluster) =>
    allClusterSet.has(cluster),
  );
  const clustersAreDefault =
    normalizedClusters.length === input.allClusters.length &&
    input.allClusters.every((cluster) => normalizedClusters.includes(cluster));
  if (!clustersAreDefault) {
    normalizedClusters.forEach((cluster) => query.append("clusters[]", cluster));
  }

  const allRoleSet = new Set(input.allRoles);
  const normalizedRoles = input.roles.filter((role) => allRoleSet.has(role));
  const rolesAreDefault =
    normalizedRoles.length === input.allRoles.length &&
    input.allRoles.every((role) => normalizedRoles.includes(role));
  if (!rolesAreDefault) {
    normalizedRoles.forEach((role) => query.append("roles[]", role));
  }

  if (input.page !== defaultPage) query.set("page", String(input.page));
  if (input.pageSize !== defaultPageSize) {
    query.set("pageSize", String(input.pageSize));
  }

  return query;
}
