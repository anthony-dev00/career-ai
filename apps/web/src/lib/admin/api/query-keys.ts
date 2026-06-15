export const adminQueryKeys = {
  root: ["admin"] as const,
  dashboard: {
    root: ["admin", "dashboard"] as const,
    summary: () => ["admin", "dashboard", "summary"] as const,
  },
  organizations: {
    root: ["admin", "organizations"] as const,
    list: (params: Record<string, string | number | boolean | undefined>) =>
      ["admin", "organizations", "list", params] as const,
    detail: (id: string) => ["admin", "organizations", "detail", id] as const,
    members: (id: string, params: Record<string, string | number | boolean | undefined>) =>
      ["admin", "organizations", "members", id, params] as const,
    membersUsage: (id: string) =>
      ["admin", "organizations", "members-usage", id] as const,
    alerts: (id: string) => ["admin", "organizations", "alerts", id] as const,
    pool: {
      root: (id: string) => ["admin", "organizations", "pool", id] as const,
      summary: (id: string) => ["admin", "organizations", "pool", id, "summary"] as const,
      analytics: (id: string) =>
        ["admin", "organizations", "pool", id, "analytics"] as const,
      transactions: (
        id: string,
        params: Record<string, string | number | boolean | undefined>,
      ) => ["admin", "organizations", "pool", id, "transactions", params] as const,
    },
  },
  sso: {
    root: (orgId: string) => ["admin", "sso", orgId] as const,
    configs: (orgId: string) => ["admin", "sso", orgId, "configs"] as const,
  },
  invites: {
    root: ["admin", "invites"] as const,
    list: (params: Record<string, string | number | boolean | undefined>) =>
      ["admin", "invites", "list", params] as const,
  },
  students: {
    root: ["admin", "students"] as const,
    list: (params: Record<string, string | number | boolean | undefined>) =>
      ["admin", "students", "list", params] as const,
  },
  workSimulations: {
    root: ["admin", "work-simulations"] as const,
    catalog: (params: Record<string, string | number | boolean | undefined>) =>
      ["admin", "work-simulations", "catalog", params] as const,
    activeGenerationBatches: () =>
      ["admin", "work-simulations", "active-generation-batches"] as const,
    template: (id: string) => ["admin", "work-simulations", "template", id] as const,
    generationBatch: (id: string) =>
      ["admin", "work-simulations", "generation-batch", id] as const,
  },
  admins: {
    root: ["admin", "admins"] as const,
    list: () => ["admin", "admins", "list"] as const,
    detail: (id: string) => ["admin", "admins", id] as const,
    assignments: (id: string) => ["admin", "admins", id, "assignments"] as const,
  },
  auditLogs: {
    root: ["admin", "audit-logs"] as const,
    list: (params: Record<string, unknown>) => ["admin", "audit-logs", "list", params] as const,
  },
  me: ["admin", "me"] as const,
};

export type AdminQueryKeyRoot = typeof adminQueryKeys;

export function isAdminQueryKey(queryKey: readonly unknown[]): boolean {
  return queryKey[0] === adminQueryKeys.root[0];
}
