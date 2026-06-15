import type { QueryClient } from "@tanstack/react-query";

import { adminQueryKeys } from "@/lib/admin/api/query-keys";

type QueryKey = readonly unknown[];

export function organizationMutationInvalidationKeys(organizationId?: string): QueryKey[] {
  const keys: QueryKey[] = [adminQueryKeys.organizations.root, adminQueryKeys.dashboard.root];
  if (organizationId) {
    keys.push(
      adminQueryKeys.organizations.detail(organizationId),
      adminQueryKeys.organizations.pool.root(organizationId),
      adminQueryKeys.organizations.alerts(organizationId),
      adminQueryKeys.organizations.membersUsage(organizationId),
    );
  }
  return keys;
}

export function inviteMutationInvalidationKeys(organizationId?: string): QueryKey[] {
  const keys: QueryKey[] = [adminQueryKeys.invites.root, adminQueryKeys.dashboard.root];
  if (organizationId) {
    keys.push(
      adminQueryKeys.organizations.members(organizationId, {
        page: 1,
        pageSize: 100,
      }),
    );
  }
  return keys;
}

export function memberMutationInvalidationKeys(organizationId: string): QueryKey[] {
  return [
    adminQueryKeys.organizations.members(organizationId, {
      page: 1,
      pageSize: 100,
    }),
    adminQueryKeys.organizations.membersUsage(organizationId),
    adminQueryKeys.dashboard.root,
  ];
}

export function poolMutationInvalidationKeys(organizationId: string): QueryKey[] {
  return [
    adminQueryKeys.organizations.detail(organizationId),
    adminQueryKeys.organizations.pool.root(organizationId),
    adminQueryKeys.organizations.alerts(organizationId),
    adminQueryKeys.organizations.membersUsage(organizationId),
    adminQueryKeys.dashboard.root,
  ];
}

export function workSimulationMutationInvalidationKeys(input?: {
  templateId?: string;
  batchId?: string;
}): QueryKey[] {
  const keys: QueryKey[] = [adminQueryKeys.workSimulations.root];
  if (input?.templateId) {
    keys.push(adminQueryKeys.workSimulations.template(input.templateId));
  }
  if (input?.batchId) {
    keys.push(adminQueryKeys.workSimulations.generationBatch(input.batchId));
  }
  return keys;
}

export function studentMutationInvalidationKeys(organizationId?: string): QueryKey[] {
  const keys: QueryKey[] = [
    adminQueryKeys.students.root,
    adminQueryKeys.dashboard.root,
  ];
  if (organizationId) {
    keys.push(
      adminQueryKeys.organizations.members(organizationId, {
        page: 1,
        pageSize: 100,
      }),
      adminQueryKeys.organizations.membersUsage(organizationId),
    );
  }
  return keys;
}

export function adminMutationInvalidationKeys(adminId?: string): QueryKey[] {
  const keys: QueryKey[] = [adminQueryKeys.admins.root, adminQueryKeys.auditLogs.root];
  if (adminId) {
    keys.push(
      adminQueryKeys.admins.detail(adminId),
      adminQueryKeys.admins.assignments(adminId),
    );
  }
  return keys;
}

export async function invalidateQueryKeys(
  queryClient: QueryClient,
  keys: QueryKey[],
) {
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}
