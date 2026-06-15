// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdminRbacProvider, useAdminRbac } from "@/components/admin/providers/AdminRbacProvider";
import { AdminPermission } from "@/lib/admin/rbac";

globalThis.React = React;

function Consumer() {
  const rbac = useAdminRbac();
  // The hook now returns null when no provider is mounted (defensive
  // change for expired-session / stale-tab / mid-deploy races). Mirror
  // the contract real consumers (OrgDetailPage, AdminDashboardClient,
  // AdminProfileMenu) follow: guard before reading.
  if (!rbac) {
    return <div data-testid="rbac-absent">no rbac</div>;
  }
  return (
    <div>
      <span data-testid="role">{rbac.role}</span>
      <span data-testid="perms">{rbac.permissions.join(",")}</span>
      <span data-testid="orgs">{rbac.assignedOrganizationIds.join(",")}</span>
    </div>
  );
}

const testValue = {
  role: "OWNER" as const,
  permissions: ["org.create", "student.view"] as AdminPermission[],
  assignedOrganizationIds: [],
};

describe("AdminRbacProvider", () => {
  it("provides role to consumer", () => {
    render(
      <AdminRbacProvider value={testValue}>
        <Consumer />
      </AdminRbacProvider>
    );
    expect(screen.getByTestId("role").textContent).toBe("OWNER");
  });

  it("provides permissions to consumer", () => {
    render(
      <AdminRbacProvider value={testValue}>
        <Consumer />
      </AdminRbacProvider>
    );
    expect(screen.getByTestId("perms").textContent).toBe("org.create,student.view");
  });

  it("provides assignedOrganizationIds to consumer", () => {
    const value = { ...testValue, assignedOrganizationIds: ["org-1"] };
    render(
      <AdminRbacProvider value={value}>
        <Consumer />
      </AdminRbacProvider>
    );
    expect(screen.getByTestId("orgs").textContent).toBe("org-1");
  });

  it("returns null when used outside provider (does not throw)", () => {
    // Verifies the defensive change: prior implementation threw, which
    // crashed the entire admin tab on session-expiry / stale-tab races.
    // The hook now returns null so callers can gracefully degrade while
    // the layout's redirect to /admin/login lands on the next pass.
    render(<Consumer />);
    expect(screen.getByTestId("rbac-absent").textContent).toBe("no rbac");
  });
});
