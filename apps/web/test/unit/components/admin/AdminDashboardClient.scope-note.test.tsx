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

const summary: AdminDashboardSummary = {
  kpis: {
    organizations: 1,
    members: 2,
    pendingInvites: 0,
    activeGenerationBatches: 0,
  },
  curriculum: null,
  recentOrganizations: [],
  recentInvites: [],
  generationBatches: [],
};

vi.mock("@/lib/admin/api/client", () => ({
  adminApi: {
    dashboardSummary: vi.fn().mockResolvedValue({
      kpis: { organizations: 1, members: 2, pendingInvites: 0, activeGenerationBatches: 0 },
      curriculum: null,
      recentOrganizations: [],
      recentInvites: [],
      generationBatches: [],
    }),
  },
}));

function renderWith(role: AdminRole) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(adminQueryKeys.dashboard.summary(), summary);
  return render(
    <QueryClientProvider client={client}>
      <AdminRbacProvider
        value={{
          role,
          permissions: [] as AdminPermission[],
          assignedOrganizationIds: role === "ACCOUNT_MANAGER" || role === "SUPPORT" ? ["org-1"] : [],
        }}
      >
        <AdminDashboardClient />
      </AdminRbacProvider>
    </QueryClientProvider>,
  );
}

describe("AdminDashboardClient org-scope note", () => {
  it("shows note for ACCOUNT_MANAGER", () => {
    renderWith("ACCOUNT_MANAGER");
    expect(screen.getByTestId("dashboard-org-scope-note")).toHaveTextContent(
      /assigned organizations/i,
    );
  });

  it("shows note for SUPPORT", () => {
    renderWith("SUPPORT");
    expect(screen.getByTestId("dashboard-org-scope-note")).toBeInTheDocument();
  });

  it("hides note for OWNER", () => {
    renderWith("OWNER");
    expect(screen.queryByTestId("dashboard-org-scope-note")).not.toBeInTheDocument();
  });

  it("hides note for ADMIN", () => {
    renderWith("ADMIN");
    expect(screen.queryByTestId("dashboard-org-scope-note")).not.toBeInTheDocument();
  });
});
