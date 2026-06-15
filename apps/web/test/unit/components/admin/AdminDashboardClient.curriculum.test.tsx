// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminRbacProvider } from "@/components/admin/providers/AdminRbacProvider";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import type { AdminPermission } from "@/lib/admin/rbac/types";
import type { AdminRole } from "@thorneai/db";
import type { AdminDashboardSummary } from "@/lib/admin/api/schemas";

globalThis.React = React;

vi.mock("@/lib/admin/api/client", () => ({
  adminApi: { dashboardSummary: vi.fn() },
}));

function makeSummary(
  withCurriculum: boolean,
): AdminDashboardSummary {
  return {
    kpis: {
      organizations: 3,
      members: 12,
      pendingInvites: 1,
      activeGenerationBatches: 0,
    },
    curriculum: withCurriculum
      ? {
          kpis: { templates: 4, units: 32, lessons: 256 },
          recentTemplates: [
            {
              id: "tpl-1",
              name: "36-Week Career Pathways",
              slug: "36-week-career-pathways",
              modelType: "FIFTY_TWO_WEEK",
              isPublished: true,
              updatedAt: "2026-05-20T00:00:00.000Z",
            },
          ],
        }
      : null,
    recentOrganizations: [],
    recentInvites: [],
    generationBatches: [],
  };
}

function renderWith(role: AdminRole, withCurriculum: boolean) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(
    adminQueryKeys.dashboard.summary(),
    makeSummary(withCurriculum),
  );
  return render(
    <QueryClientProvider client={client}>
      <AdminRbacProvider
        value={{
          role,
          permissions: [] as AdminPermission[],
          assignedOrganizationIds:
            role === "ACCOUNT_MANAGER" || role === "SUPPORT" ? ["org-1"] : [],
        }}
      >
        <AdminDashboardClient />
      </AdminRbacProvider>
    </QueryClientProvider>,
  );
}

describe("AdminDashboardClient curriculum block", () => {
  it("renders curriculum KPIs and recent templates for OWNER", () => {
    renderWith("OWNER", true);
    expect(screen.getByTestId("dashboard-curriculum-kpis")).toBeInTheDocument();
    expect(
      screen.getByTestId("dashboard-recent-curriculum"),
    ).toBeInTheDocument();
    expect(screen.getByText("36-Week Career Pathways")).toBeInTheDocument();
  });

  it("renders curriculum block for ADMIN", () => {
    renderWith("ADMIN", true);
    expect(screen.getByTestId("dashboard-curriculum-kpis")).toBeInTheDocument();
  });

  it("hides curriculum block for ACCOUNT_MANAGER (null curriculum)", () => {
    renderWith("ACCOUNT_MANAGER", false);
    expect(
      screen.queryByTestId("dashboard-curriculum-kpis"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("dashboard-recent-curriculum"),
    ).not.toBeInTheDocument();
  });

  it("hides curriculum block for SUPPORT (null curriculum)", () => {
    renderWith("SUPPORT", false);
    expect(
      screen.queryByTestId("dashboard-curriculum-kpis"),
    ).not.toBeInTheDocument();
  });
});
