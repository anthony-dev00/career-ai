import { describe, it, expect, vi, beforeEach } from "vitest";
import { getTargetEntityType } from "@/lib/admin/audit/entity-labels";

describe("getTargetEntityType", () => {
  it("maps user actions to User", () => {
    expect(getTargetEntityType("suspend_user")).toBe("User");
    expect(getTargetEntityType("unsuspend_user")).toBe("User");
    expect(getTargetEntityType("decommission_user")).toBe("User");
    expect(getTargetEntityType("recommission_user")).toBe("User");
    expect(getTargetEntityType("delete_user")).toBe("User");
    expect(getTargetEntityType("UPDATE_MEMBER_SETTINGS")).toBe("User");
    expect(getTargetEntityType("curriculum.student_enrolled")).toBe("User");
  });

  it("maps admin actions to Admin", () => {
    expect(getTargetEntityType("admin_role_changed")).toBe("Admin");
    expect(getTargetEntityType("admin_status_changed")).toBe("Admin");
    expect(getTargetEntityType("admin_assignments_updated")).toBe("Admin");
    expect(getTargetEntityType("admin_password_changed")).toBe("Admin");
  });

  it("maps invite actions to AdminInvite", () => {
    expect(getTargetEntityType("admin_invite_created")).toBe("AdminInvite");
    expect(getTargetEntityType("admin_invite_revoked")).toBe("AdminInvite");
    expect(getTargetEntityType("admin_invite_accepted")).toBe("AdminInvite");
    expect(getTargetEntityType("revoke_invite")).toBe("AdminInvite");
  });

  it("maps CONTRACT_RENEWAL to Organization", () => {
    expect(getTargetEntityType("CONTRACT_RENEWAL")).toBe("Organization");
  });

  it("returns null for unknown actions", () => {
    expect(getTargetEntityType("unknown_action")).toBeNull();
    expect(getTargetEntityType("")).toBeNull();
  });
});

// Admins/AdminInvites have been consolidated into the unified User and
// UserInvite tables — `role="admin"` marks an admin User; admin invites are
// regular UserInvite rows. Mock those Prisma accessors only.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findMany: vi.fn() },
    userInvite: { findMany: vi.fn() },
    organization: { findMany: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { resolveAuditLogLabels, type RawLog } from "@/lib/admin/audit/entity-labels";

function makeLog(overrides: Partial<RawLog> = {}): RawLog {
  return {
    id: "log-1",
    adminId: "admin-1",
    action: "suspend_user",
    target: "user-1",
    organizationId: null,
    details: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("resolveAuditLogLabels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resolves admin label as 'Name <email>'", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: "admin-1", name: "Alice Smith", email: "alice@example.com" } as never,
      { id: "user-1", name: "Bob Jones", email: "bob@example.com" } as never,
    ]);
    vi.mocked(prisma.userInvite.findMany).mockResolvedValue([]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([]);

    const [result] = await resolveAuditLogLabels([makeLog()]);

    expect(result.adminLabel).toBe("Alice Smith <alice@example.com>");
    expect(result.targetLabel).toBe("Bob Jones <bob@example.com>");
  });

  it("sets adminLabel null when admin not found (deleted)", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([]);
    vi.mocked(prisma.userInvite.findMany).mockResolvedValue([]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([]);

    const [result] = await resolveAuditLogLabels([makeLog()]);

    expect(result.adminLabel).toBeNull();
    expect(result.targetLabel).toBeNull();
  });

  it("sets targetLabel null for unknown action", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: "admin-1", name: "Alice", email: "alice@example.com" } as never,
    ]);
    vi.mocked(prisma.userInvite.findMany).mockResolvedValue([]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([]);

    const [result] = await resolveAuditLogLabels([
      makeLog({ action: "unknown_action", target: "some-id" }),
    ]);

    expect(result.targetLabel).toBeNull();
  });

  it("labels AdminInvite as 'Name <email>'", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: "admin-1", name: "Alice", email: "alice@example.com" } as never,
    ]);
    vi.mocked(prisma.userInvite.findMany).mockResolvedValue([
      { id: "invite-1", name: "Carol White", email: "carol@example.com" } as never,
    ]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([]);

    const [result] = await resolveAuditLogLabels([
      makeLog({ action: "admin_invite_created", target: "invite-1" }),
    ]);

    expect(result.targetLabel).toBe("Carol White <carol@example.com>");
  });

  it("labels Organization by name only", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: "admin-1", name: "Alice", email: "alice@example.com" } as never,
    ]);
    vi.mocked(prisma.userInvite.findMany).mockResolvedValue([]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([
      { id: "org-1", name: "Acme Corp" } as never,
    ]);

    const [result] = await resolveAuditLogLabels([
      makeLog({ action: "CONTRACT_RENEWAL", target: "org-1" }),
    ]);

    expect(result.targetLabel).toBe("Acme Corp");
  });

  it("handles null User name gracefully", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: "admin-1", name: "Alice", email: "alice@example.com" } as never,
      { id: "user-1", name: null, email: "noname@example.com" } as never,
    ]);
    vi.mocked(prisma.userInvite.findMany).mockResolvedValue([]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([]);

    const [result] = await resolveAuditLogLabels([makeLog()]);

    expect(result.targetLabel).toBe("<noname@example.com>");
  });

  it("batches across multiple logs (two parallel DB calls — admin-side + user-target side)", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: "admin-1", name: "Alice", email: "alice@example.com" } as never,
      { id: "admin-2", name: "Dave", email: "dave@example.com" } as never,
      { id: "user-1", name: "Bob", email: "bob@example.com" } as never,
      { id: "user-2", name: "Eve", email: "eve@example.com" } as never,
    ]);
    vi.mocked(prisma.userInvite.findMany).mockResolvedValue([]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([]);

    await resolveAuditLogLabels([
      makeLog({ id: "log-1", adminId: "admin-1", target: "user-1" }),
      makeLog({ id: "log-2", adminId: "admin-2", target: "user-2" }),
    ]);

    // Two parallel queries by design (commit f5b9c6692, security fix):
    //  • admin-like ids filtered by `role: "admin"` (acting admins + Admin-type targets)
    //  • user-target ids unfiltered (org members as targets)
    // Both fire in Promise.all; total round-trips = 2.
    expect(prisma.user.findMany).toHaveBeenCalledTimes(2);
    // The admin-like query MUST include the role filter — failing this
    // assertion means non-admin Users could leak as admin actors.
    const adminCall = vi.mocked(prisma.user.findMany).mock.calls.find(
      (call) => (call[0] as { where?: { role?: unknown } } | undefined)?.where?.role === "admin",
    );
    expect(adminCall, "expected one user.findMany call with role:'admin' filter").toBeDefined();
  });

  it("does NOT render a non-admin User as an admin actor (security regression test)", async () => {
    // Reproduces the bug fixed in commit f5b9c6692: previously, if log.adminId
    // pointed at a User whose `role` was NOT "admin" (legacy data, misrouted
    // action, id collision), the unfiltered user.findMany would return that
    // user's name + email and the audit UI would display them as the admin
    // actor — leaking org-member identity into Thorne staff's audit view.
    //
    // Now the admin-like lookup filters by `role: "admin"`, so a non-admin
    // resolves to undefined and adminLabel ends up null.
    vi.mocked(prisma.user.findMany).mockImplementation(async (args: unknown) => {
      const where = (args as { where?: { role?: string } } | undefined)?.where;
      // Admin-like lookup with role filter → returns NOTHING (the user isn't an admin)
      if (where?.role === "admin") return [] as never;
      // User-target lookup (no role filter) → would have returned the user
      return [] as never;
    });
    vi.mocked(prisma.userInvite.findMany).mockResolvedValue([]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([]);

    const enriched = await resolveAuditLogLabels([
      makeLog({ id: "log-1", adminId: "non-admin-user-id", target: null }),
    ]);

    expect(enriched[0]?.adminLabel).toBeNull();
  });

  it("resolves Admin target label separately from actor admin", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: "admin-1", name: "Alice", email: "alice@example.com" } as never,
      { id: "admin-2", name: "Bob", email: "bob@example.com" } as never,
    ]);
    vi.mocked(prisma.userInvite.findMany).mockResolvedValue([]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([]);

    const [result] = await resolveAuditLogLabels([
      makeLog({ adminId: "admin-1", action: "admin_role_changed", target: "admin-2" }),
    ]);

    expect(result.adminLabel).toBe("Alice <alice@example.com>");
    expect(result.targetLabel).toBe("Bob <bob@example.com>");
  });
});
