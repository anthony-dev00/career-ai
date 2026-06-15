// apps/web/test/unit/lib/admin/rbac/get-admin-permissions.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({
  getSessionFromCookies: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
  },
}));

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAdminPermissions } from "@/lib/admin/rbac/get-admin-permissions";

const mockSession = (isAdmin: boolean, id = "admin-1") =>
  ({ user: { id, isAdmin } } as any);

type AdminQueryResult = {
  role: string;
  adminRole: string;
  status: string;
  organizationAssignments: { organizationId: string }[];
};

const mockAdmin = (role: string, orgIds: string[] = []): AdminQueryResult => ({
  role: "admin",
  adminRole: role,
  status: "ACTIVE",
  organizationAssignments: orgIds.map((organizationId) => ({ organizationId })),
});

describe("getAdminPermissions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null when no session", async () => {
    vi.mocked(getSessionFromCookies).mockResolvedValue(null);
    const result = await getAdminPermissions();
    expect(result).toBeNull();
  });

  it("returns null when session user is not admin", async () => {
    vi.mocked(getSessionFromCookies).mockResolvedValue(mockSession(false));
    const result = await getAdminPermissions();
    expect(result).toBeNull();
  });

  it("returns null when admin not found in DB", async () => {
    vi.mocked(getSessionFromCookies).mockResolvedValue(mockSession(true));
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    const result = await getAdminPermissions();
    expect(result).toBeNull();
  });

  it("returns null when admin status is not ACTIVE", async () => {
    vi.mocked(getSessionFromCookies).mockResolvedValue(mockSession(true));
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      ...mockAdmin("OWNER"),
      status: "DECOMMISSIONED",
    } as any);
    const result = await getAdminPermissions();
    expect(result).toBeNull();
  });

  it("returns role, permissions, and assignedOrganizationIds for OWNER", async () => {
    vi.mocked(getSessionFromCookies).mockResolvedValue(mockSession(true));
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockAdmin("OWNER") as any);
    const result = await getAdminPermissions();
    expect(result).not.toBeNull();
    expect(result!.role).toBe("OWNER");
    expect(result!.assignedOrganizationIds).toEqual([]);
    expect(result!.permissions).toContain("org.create");
    expect(result!.permissions).toContain("curriculum.view");
  });

  it("returns only CONTENT_MANAGER permissions for CONTENT_MANAGER", async () => {
    vi.mocked(getSessionFromCookies).mockResolvedValue(mockSession(true));
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockAdmin("CONTENT_MANAGER") as any);
    const result = await getAdminPermissions();
    expect(result!.role).toBe("CONTENT_MANAGER");
    expect(result!.permissions).toContain("curriculum.view");
    expect(result!.permissions).toContain("simulation.view");
    expect(result!.permissions).not.toContain("org.create");
    expect(result!.permissions).not.toContain("student.view");
  });

  it("returns assignedOrganizationIds for ACCOUNT_MANAGER", async () => {
    vi.mocked(getSessionFromCookies).mockResolvedValue(mockSession(true));
    vi.mocked(prisma.user.findUnique).mockResolvedValue(
      mockAdmin("ACCOUNT_MANAGER", ["org-1", "org-2"]) as any
    );
    const result = await getAdminPermissions();
    expect(result!.role).toBe("ACCOUNT_MANAGER");
    expect(result!.assignedOrganizationIds).toEqual(["org-1", "org-2"]);
  });
});
