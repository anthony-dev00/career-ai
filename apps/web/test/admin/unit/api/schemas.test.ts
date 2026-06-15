import { describe, expect, it } from "vitest";

import {
  AdminDashboardSummarySchema,
  AdminOrganizationsResponseSchema,
} from "@/lib/admin/api/schemas";

describe("admin API schemas", () => {
  it("parses organization list payload", () => {
    const parsed = AdminOrganizationsResponseSchema.parse({
      organizations: [
        {
          id: "org_1",
          name: "Acme",
          slug: "acme",
          tokensMonthly: 1000,
          tokenStartDate: new Date().toISOString(),
          tokenEndDate: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          membersCount: 4,
          invitesCount: 2,
        },
      ],
      meta: {
        page: 1,
        pageSize: 20,
        total: 1,
        totalPages: 1,
      },
      filters: {
        search: "ac",
        sortBy: "createdAt",
        sortDir: "desc",
      },
    });

    expect(parsed.organizations[0]?.name).toBe("Acme");
  });

  it("rejects invalid dashboard summary payload", () => {
    expect(() =>
      AdminDashboardSummarySchema.parse({
        kpis: {
          organizations: -1,
          members: 0,
          pendingInvites: 0,
          activeGenerationBatches: 0,
        },
        recentOrganizations: [],
        recentInvites: [],
        generationBatches: [],
      }),
    ).toThrow();
  });
});
