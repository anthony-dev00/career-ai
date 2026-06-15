import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const layoutPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../src/app/(dashboard)/layout.tsx",
);

describe("(dashboard) layout student branch", () => {
  it("passes dashboardTourStep to StudentLayoutShell", () => {
    const src = readFileSync(layoutPath, "utf8");
    expect(src).toContain("dashboardTourStep={dashboardTourStep}");
    // Profile select must include the dashboard-tour booleans, the
    // onboarding interests blob, and the per-module tour-state JSON. Order
    // and formatting can vary, so assert each key independently.
    expect(src).toMatch(/userProfile\.findUnique/);
    expect(src).toMatch(/dashboardTourCompleted:\s*true/);
    expect(src).toMatch(/dashboardTourStep:\s*true/);
    expect(src).toMatch(/onboardingInterests:\s*true/);
    expect(src).toMatch(/moduleTourState:\s*true/);
  });

  it("uses one OrganizationsProvider wrapping both StudentLayoutShell and DashboardLayoutClient branches", () => {
    const src = readFileSync(layoutPath, "utf8");
    const providerOpen = src.indexOf("<OrganizationsProvider>");
    const ternary = src.indexOf('sidebarRole === "STUDENT" ?');
    const shellOpen = src.indexOf("<StudentLayoutShell");
    const dashboardOpen = src.indexOf("<DashboardLayoutClient");
    const providerClose = src.lastIndexOf("</OrganizationsProvider>");
    expect(providerOpen).toBeGreaterThan(-1);
    expect(ternary).toBeGreaterThan(providerOpen);
    expect(shellOpen).toBeGreaterThan(ternary);
    expect(dashboardOpen).toBeGreaterThan(ternary);
    expect(providerClose).toBeGreaterThan(shellOpen);
    expect(providerClose).toBeGreaterThan(dashboardOpen);
    expect(src.match(/<OrganizationsProvider>/g)?.length).toBe(1);
  });
});
