import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  PERMISSION_MATRIX,
  hasPermission,
} from "@/lib/admin/rbac";

describe("PERMISSION_MATRIX", () => {
  it("OWNER has every permission", () => {
    const allPermissions = Object.values(PERMISSIONS);
    for (const p of allPermissions) {
      expect(PERMISSION_MATRIX.OWNER.has(p)).toBe(true);
    }
  });

  it("ADMIN does not have individual-student MUTATION permissions (FERPA boundary)", () => {
    // FERPA-driven invariant: workspace admins observe student records
    // (STUDENT_VIEW remains for support oversight) but cannot directly
    // INVITE / REVOKE / SUSPEND / DECOMMISSION / BULK_ACTION on them.
    // Every student mutation must run through the customer's own org-admin
    // gate (requireOrgAdmin), not Thorne staff.
    const ferpaRestricted = [
      PERMISSIONS.STUDENT_INVITE,
      PERMISSIONS.STUDENT_REVOKE_INVITE,
      PERMISSIONS.STUDENT_SUSPEND,
      PERMISSIONS.STUDENT_DECOMMISSION,
      PERMISSIONS.STUDENT_BULK_ACTION,
    ];
    for (const p of ferpaRestricted) {
      expect(PERMISSION_MATRIX.ADMIN.has(p)).toBe(false);
    }
    // STUDENT_VIEW IS retained — read-only oversight is allowed.
    expect(PERMISSION_MATRIX.ADMIN.has(PERMISSIONS.STUDENT_VIEW)).toBe(true);
  });

  it("ADMIN does not have privileged admin-management, org-delete, SSO, or view-as-org audit", () => {
    // SSO_MANAGE is excluded because workspace admins do not own org SSO —
    // the org-admin gate (requireOrgAdmin) does. Break-glass remains an
    // OWNER-only support tool via ALL_PERMISSIONS.
    //
    // AUDIT_VIEW_ORG_INTERNAL (Phase 5 of the human-readable audit-logs
    // rework) is also OWNER-only — same blast-radius tier as ORG_DELETE.
    const privileged = [
      PERMISSIONS.ADMIN_INVITE,
      PERMISSIONS.ADMIN_REMOVE,
      PERMISSIONS.ADMIN_CHANGE_ROLE,
      PERMISSIONS.ORG_DELETE,
      PERMISSIONS.SSO_MANAGE,
      PERMISSIONS.AUDIT_VIEW_ORG_INTERNAL,
    ];
    for (const p of privileged) {
      expect(PERMISSION_MATRIX.ADMIN.has(p)).toBe(false);
    }
  });

  it("ADMIN retains org, pool, curriculum, simulation, dashboard, audit, sessions, observe permissions", () => {
    // Pinned explicit allowlist — adding a new ADMIN-tier permission must
    // come with a deliberate test update so reviewers see the blast-radius
    // change. STUDENT_VIEW stays (FERPA-compliant observation); SSO_MANAGE
    // is OUT (lives at org-admin gate). USERS_MANAGE_SESSIONS is for the
    // session-revocation support tool.
    const expected = [
      PERMISSIONS.ADMIN_VIEW,
      PERMISSIONS.ORG_ASSIGN_ADMIN,
      PERMISSIONS.AUDIT_VIEW,
      PERMISSIONS.ORG_CREATE,
      PERMISSIONS.ORG_EDIT,
      PERMISSIONS.ORG_VIEW,
      PERMISSIONS.STUDENT_VIEW,
      PERMISSIONS.POOL_VIEW,
      PERMISSIONS.POOL_CREATE,
      PERMISSIONS.POOL_TOPUP,
      PERMISSIONS.POOL_SET_CAP,
      PERMISSIONS.POOL_SET_RATE_LIMITS,
      PERMISSIONS.CURRICULUM_VIEW,
      PERMISSIONS.CURRICULUM_MANAGE,
      PERMISSIONS.CURRICULUM_PUBLISH,
      PERMISSIONS.SIMULATION_VIEW,
      PERMISSIONS.SIMULATION_MANAGE,
      PERMISSIONS.DASHBOARD_GLOBAL,
      PERMISSIONS.DASHBOARD_ORG,
      PERMISSIONS.USERS_MANAGE_SESSIONS,
    ];
    expect(PERMISSION_MATRIX.ADMIN.size).toBe(expected.length);
    for (const p of expected) {
      expect(PERMISSION_MATRIX.ADMIN.has(p)).toBe(true);
    }
  });

  it("CONTENT_MANAGER only has curriculum and simulation permissions", () => {
    const expected = [
      PERMISSIONS.CURRICULUM_VIEW,
      PERMISSIONS.CURRICULUM_MANAGE,
      PERMISSIONS.SIMULATION_VIEW,
      PERMISSIONS.SIMULATION_MANAGE,
    ];
    expect(PERMISSION_MATRIX.CONTENT_MANAGER.size).toBe(expected.length);
    for (const p of expected) {
      expect(PERMISSION_MATRIX.CONTENT_MANAGER.has(p)).toBe(true);
    }
  });

  it("ACCOUNT_MANAGER has org/pool/observe permissions but no curriculum/simulation/student-mutation (FERPA)", () => {
    // FERPA boundary: ACCOUNT_MANAGER observes student records for billing /
    // support context but cannot mutate them. STUDENT_VIEW yes; INVITE /
    // REVOKE / SUSPEND / DECOMMISSION / BULK_ACTION all no.
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.CURRICULUM_VIEW),
    ).toBe(false);
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.SIMULATION_MANAGE),
    ).toBe(false);
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.ORG_VIEW),
    ).toBe(true);
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.STUDENT_VIEW),
    ).toBe(true);
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.POOL_VIEW),
    ).toBe(true);
    // Mutation perms removed by deliberate FERPA policy choice — every
    // student mutation must run through requireOrgAdmin, not Thorne staff.
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.STUDENT_INVITE),
    ).toBe(false);
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.STUDENT_REVOKE_INVITE),
    ).toBe(false);
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.STUDENT_SUSPEND),
    ).toBe(false);
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.STUDENT_DECOMMISSION),
    ).toBe(false);
    expect(
      PERMISSION_MATRIX.ACCOUNT_MANAGER.has(PERMISSIONS.STUDENT_BULK_ACTION),
    ).toBe(false);
  });

  it("SUPPORT has view-only permissions", () => {
    const expected = [
      PERMISSIONS.AUDIT_VIEW,
      PERMISSIONS.ORG_VIEW,
      PERMISSIONS.STUDENT_VIEW,
      PERMISSIONS.POOL_VIEW,
      PERMISSIONS.DASHBOARD_ORG,
    ];
    expect(PERMISSION_MATRIX.SUPPORT.size).toBe(expected.length);
    for (const p of expected) {
      expect(PERMISSION_MATRIX.SUPPORT.has(p)).toBe(true);
    }
  });
});

describe("ADMIN_VIEW permission (Settings nav gate)", () => {
  it("ADMIN has ADMIN_VIEW", () => {
    expect(PERMISSION_MATRIX.ADMIN.has(PERMISSIONS.ADMIN_VIEW)).toBe(true);
  });

  it("OWNER has ADMIN_VIEW", () => {
    expect(PERMISSION_MATRIX.OWNER.has(PERMISSIONS.ADMIN_VIEW)).toBe(true);
  });

  it("non-admin-management roles do not have ADMIN_VIEW", () => {
    for (const role of ["CONTENT_MANAGER", "ACCOUNT_MANAGER", "SUPPORT"] as const) {
      expect(PERMISSION_MATRIX[role].has(PERMISSIONS.ADMIN_VIEW)).toBe(false);
    }
  });
});

describe("hasPermission", () => {
  it("returns true when role has the permission", () => {
    expect(hasPermission("OWNER", PERMISSIONS.ADMIN_INVITE)).toBe(true);
    expect(hasPermission("ADMIN", PERMISSIONS.ORG_CREATE)).toBe(true);
  });

  it("returns false when role lacks the permission", () => {
    expect(hasPermission("SUPPORT", PERMISSIONS.ORG_EDIT)).toBe(false);
    expect(hasPermission("CONTENT_MANAGER", PERMISSIONS.ADMIN_INVITE)).toBe(
      false,
    );
  });
});
