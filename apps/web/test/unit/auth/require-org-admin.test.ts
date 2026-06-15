import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetSession = vi.fn();
vi.mock("@/lib/auth", () => ({
  getSessionFromCookies: (...args: unknown[]) => mockGetSession(...args),
}));

const mockMemberFindFirst = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    organizationMember: {
      findFirst: (...args: unknown[]) => mockMemberFindFirst(...args),
    },
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("requireOrgAdmin", () => {
  it("throws OrgAdminRequiredError (status 403) when no session", async () => {
    const { requireOrgAdmin, OrgAdminRequiredError } = await import(
      "@/lib/auth/require-org-admin"
    );

    mockGetSession.mockResolvedValueOnce(null);

    await expect(requireOrgAdmin()).rejects.toBeInstanceOf(OrgAdminRequiredError);
    expect(mockMemberFindFirst).not.toHaveBeenCalled();
  });

  it("throws when session has no organizationId", async () => {
    const { requireOrgAdmin, OrgAdminRequiredError } = await import(
      "@/lib/auth/require-org-admin"
    );

    mockGetSession.mockResolvedValueOnce({
      user: { id: "user_1", organizationId: null, organizationRole: "ORG_ADMIN" },
    });

    await expect(requireOrgAdmin()).rejects.toBeInstanceOf(OrgAdminRequiredError);
    // Should short-circuit before hitting the DB.
    expect(mockMemberFindFirst).not.toHaveBeenCalled();
  });

  it("throws when DB role is STUDENT (even if JWT claim says otherwise)", async () => {
    const { requireOrgAdmin, OrgAdminRequiredError } = await import(
      "@/lib/auth/require-org-admin"
    );

    mockGetSession.mockResolvedValueOnce({
      user: {
        id: "user_1",
        organizationId: "org_1",
        organizationRole: "ORG_ADMIN", // stale JWT
      },
    });
    mockMemberFindFirst.mockResolvedValueOnce({ role: "STUDENT" });

    await expect(requireOrgAdmin()).rejects.toBeInstanceOf(OrgAdminRequiredError);
  });

  it("throws when DB role is TEACHER", async () => {
    const { requireOrgAdmin, OrgAdminRequiredError } = await import(
      "@/lib/auth/require-org-admin"
    );

    mockGetSession.mockResolvedValueOnce({
      user: {
        id: "user_1",
        organizationId: "org_1",
        organizationRole: "TEACHER",
      },
    });
    mockMemberFindFirst.mockResolvedValueOnce({ role: "TEACHER" });

    await expect(requireOrgAdmin()).rejects.toBeInstanceOf(OrgAdminRequiredError);
  });

  it("throws when membership is missing (e.g. removed user)", async () => {
    const { requireOrgAdmin, OrgAdminRequiredError } = await import(
      "@/lib/auth/require-org-admin"
    );

    mockGetSession.mockResolvedValueOnce({
      user: {
        id: "user_1",
        organizationId: "org_1",
        organizationRole: "ORG_ADMIN",
      },
    });
    mockMemberFindFirst.mockResolvedValueOnce(null);

    await expect(requireOrgAdmin()).rejects.toBeInstanceOf(OrgAdminRequiredError);
  });

  it("returns userId + organizationId when DB role is ORG_ADMIN", async () => {
    const { requireOrgAdmin } = await import("@/lib/auth/require-org-admin");

    mockGetSession.mockResolvedValueOnce({
      user: {
        id: "user_1",
        organizationId: "org_1",
        organizationRole: "ORG_ADMIN",
      },
    });
    mockMemberFindFirst.mockResolvedValueOnce({ role: "ORG_ADMIN" });

    const result = await requireOrgAdmin();
    expect(result).toEqual({ userId: "user_1", organizationId: "org_1" });

    // Confirms we filter by ACTIVE status — stale INVITED/REMOVED memberships
    // must not grant access.
    expect(mockMemberFindFirst).toHaveBeenCalledWith({
      where: {
        organizationId: "org_1",
        userId: "user_1",
        status: "ACTIVE",
      },
      select: { role: true },
    });
  });

  it("attaches HTTP status 403 to the thrown error", async () => {
    const { requireOrgAdmin } = await import("@/lib/auth/require-org-admin");

    mockGetSession.mockResolvedValueOnce(null);

    try {
      await requireOrgAdmin();
      throw new Error("expected requireOrgAdmin to throw");
    } catch (err) {
      const e = err as { status?: number; message: string };
      expect(e.status).toBe(403);
      expect(e.message).toBe("FORBIDDEN");
    }
  });
});
