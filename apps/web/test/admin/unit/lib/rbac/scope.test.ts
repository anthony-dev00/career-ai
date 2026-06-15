import { describe, expect, it } from "vitest";
import { isOrgScoped, canAccessOrganization } from "@/lib/admin/rbac";

describe("isOrgScoped", () => {
  it("returns true for ACCOUNT_MANAGER", () => {
    expect(isOrgScoped("ACCOUNT_MANAGER")).toBe(true);
  });

  it("returns true for SUPPORT", () => {
    expect(isOrgScoped("SUPPORT")).toBe(true);
  });

  it("returns false for OWNER", () => {
    expect(isOrgScoped("OWNER")).toBe(false);
  });

  it("returns false for ADMIN", () => {
    expect(isOrgScoped("ADMIN")).toBe(false);
  });

  it("returns false for CONTENT_MANAGER", () => {
    expect(isOrgScoped("CONTENT_MANAGER")).toBe(false);
  });
});

describe("canAccessOrganization", () => {
  it("returns true for global roles regardless of assignments", () => {
    expect(canAccessOrganization("ADMIN", "org-1", [])).toBe(true);
    expect(canAccessOrganization("OWNER", "org-1", [])).toBe(true);
    expect(canAccessOrganization("CONTENT_MANAGER", "org-1", [])).toBe(true);
  });

  it("returns true for org-scoped roles when org is in assignments", () => {
    expect(
      canAccessOrganization("ACCOUNT_MANAGER", "org-1", ["org-1", "org-2"]),
    ).toBe(true);
    expect(
      canAccessOrganization("SUPPORT", "org-2", ["org-1", "org-2"]),
    ).toBe(true);
  });

  it("returns false for org-scoped roles when org is not in assignments", () => {
    expect(
      canAccessOrganization("SUPPORT", "org-1", ["org-2"]),
    ).toBe(false);
    expect(
      canAccessOrganization("ACCOUNT_MANAGER", "org-3", ["org-1", "org-2"]),
    ).toBe(false);
  });

  it("returns false for org-scoped roles with empty assignments", () => {
    expect(
      canAccessOrganization("SUPPORT", "org-1", []),
    ).toBe(false);
  });
});
