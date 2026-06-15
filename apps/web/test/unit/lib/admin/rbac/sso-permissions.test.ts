import { describe, it, expect } from "vitest";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { hasPermission } from "@/lib/admin/rbac/permissions";

describe("SSO_MANAGE permission", () => {
  it("exists in PERMISSIONS", () => {
    expect(PERMISSIONS.SSO_MANAGE).toBe("sso.manage");
  });

  it("is granted to OWNER (break-glass support tool)", () => {
    expect(hasPermission("OWNER", PERMISSIONS.SSO_MANAGE)).toBe(true);
  });

  // SSO management itself moved to the org-admin gate (requireOrgAdmin).
  // The remaining workspace-admin SSO routes (audit, break-glass) are
  // OWNER-only support tools.
  it("is NOT granted to ADMIN", () => {
    expect(hasPermission("ADMIN", PERMISSIONS.SSO_MANAGE)).toBe(false);
  });

  it("is NOT granted to CONTENT_MANAGER", () => {
    expect(hasPermission("CONTENT_MANAGER", PERMISSIONS.SSO_MANAGE)).toBe(false);
  });

  it("is NOT granted to ACCOUNT_MANAGER", () => {
    expect(hasPermission("ACCOUNT_MANAGER", PERMISSIONS.SSO_MANAGE)).toBe(false);
  });

  it("is NOT granted to SUPPORT", () => {
    expect(hasPermission("SUPPORT", PERMISSIONS.SSO_MANAGE)).toBe(false);
  });
});

describe("AUDIT_VIEW permission for SSO audit access", () => {
  it("is granted to ACCOUNT_MANAGER (read-only audit)", () => {
    expect(hasPermission("ACCOUNT_MANAGER", PERMISSIONS.AUDIT_VIEW)).toBe(true);
  });

  it("is granted to SUPPORT (read-only audit)", () => {
    expect(hasPermission("SUPPORT", PERMISSIONS.AUDIT_VIEW)).toBe(true);
  });
});
