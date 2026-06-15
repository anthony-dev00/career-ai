import { z } from "zod";

import {
  AdminDashboardSummarySchema,
  AdminActiveWorkSimulationGenerationBatchesResponseSchema,
  AdminInvitesResponseSchema,
  AdminMembersResponseSchema,
  AdminOrganizationDetailResponseSchema,
  AdminOrganizationsResponseSchema,
  AdminStudentsResponseSchema,
  AdminWorkSimulationCatalogResponseSchema,
  AdminListResponseSchema,
  AdminAssignmentsResponseSchema,
  AuditLogsResponseSchema,
  AdminMeResponseSchema,
} from "@/lib/admin/api/schemas";

type FetchOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
};

async function parseJsonResponse<TSchema extends z.ZodTypeAny>(
  response: Response,
  schema: TSchema,
) {
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload
        ? String((payload as { error?: string }).error ?? "Request failed.")
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }

  return schema.parse(payload);
}

export async function adminFetch<TSchema extends z.ZodTypeAny>(
  url: string,
  schema: TSchema,
  init?: FetchOptions,
): Promise<z.infer<TSchema>> {
  const response = await fetch(url, {
    ...init,
    cache: init?.cache ?? "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    body:
      init?.body === undefined
        ? undefined
        : typeof init.body === "string"
          ? init.body
          : JSON.stringify(init.body),
  });

  return parseJsonResponse(response, schema);
}

export const adminApi = {
  dashboardSummary: () =>
    adminFetch("/api/admin/dashboard/summary", AdminDashboardSummarySchema),

  organizations: (query: URLSearchParams) =>
    adminFetch(
      `/api/admin/organizations?${query.toString()}`,
      AdminOrganizationsResponseSchema,
    ),

  organizationDetail: (organizationId: string) =>
    adminFetch(
      `/api/admin/organizations/${organizationId}`,
      AdminOrganizationDetailResponseSchema,
    ),

  invites: (query: URLSearchParams) =>
    adminFetch(`/api/admin/invites?${query.toString()}`, AdminInvitesResponseSchema),

  students: (query: URLSearchParams) =>
    adminFetch(`/api/admin/students?${query.toString()}`, AdminStudentsResponseSchema),

  members: (organizationId: string, query: URLSearchParams) =>
    adminFetch(
      `/api/admin/organizations/${organizationId}/users?${query.toString()}`,
      AdminMembersResponseSchema,
    ),

  workSimulationCatalog: (query: URLSearchParams) =>
    adminFetch(
      `/api/admin/work-simulations/catalog?${query.toString()}`,
      AdminWorkSimulationCatalogResponseSchema,
    ),

  activeWorkSimulationGenerationBatches: () =>
    adminFetch(
      "/api/admin/work-simulations/generations/active",
      AdminActiveWorkSimulationGenerationBatchesResponseSchema,
    ),

  adminsList: () =>
    adminFetch("/api/admin/admins", AdminListResponseSchema),

  adminAssignments: (adminId: string) =>
    adminFetch(`/api/admin/admins/${adminId}/assignments`, AdminAssignmentsResponseSchema),

  auditLogs: (query: URLSearchParams) =>
    adminFetch(`/api/admin/audit-logs?${query.toString()}`, AuditLogsResponseSchema),

  adminMe: () =>
    adminFetch("/api/admin/me", AdminMeResponseSchema),
};
