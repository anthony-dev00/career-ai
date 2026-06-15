import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before module import
// ---------------------------------------------------------------------------

vi.mock("@/lib/auth", () => ({
  getSessionFromCookies: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: {
      findUnique: vi.fn(),
    },
  };
  return { prisma };
});

// ---------------------------------------------------------------------------
// Imports — after mocks
// ---------------------------------------------------------------------------

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  requireAdminPermission,
  requireAdminContext,
  PERMISSIONS,
} from "@/lib/admin/rbac";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

const mockGetSession = getSessionFromCookies as ReturnType<typeof vi.fn>;
const mockFindUnique = prisma.user.findUnique as ReturnType<typeof vi.fn>;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function adminSession(overrides: Record<string, unknown> = {}) {
  return {
    user: {
      id: "admin-1",
      email: "admin@test.com",
      name: "Admin",
      isAdmin: true,
      adminRole: "OWNER",
      organizationId: null,
      organizationRole: null,
      status: null,
      ...overrides,
    },
    jwt: "token",
    expires: null,
  };
}

function activeAdmin(
  role: string,
  orgIds: string[] = [],
) {
  // Admin context is read from the unified User table.
  return {
    id: "admin-1",
    role: "admin",
    adminRole: role,
    status: "ACTIVE",
    organizationAssignments: orgIds.map((id) => ({ organizationId: id })),
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("requireAdminPermission", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns context for active admin with correct permission", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue(activeAdmin("OWNER"));

    const ctx = await requireAdminPermission(PERMISSIONS.ADMIN_INVITE);

    expect(ctx).toEqual({
      adminId: "admin-1",
      role: "OWNER",
      assignedOrganizationIds: [],
    });
  });

  it("throws 401 when no session exists", async () => {
    mockGetSession.mockResolvedValue(null);

    await expect(
      requireAdminPermission(PERMISSIONS.ORG_VIEW),
    ).rejects.toMatchObject({ message: "UNAUTHORIZED", status: 401 });
  });

  it("throws 401 when session is not admin", async () => {
    mockGetSession.mockResolvedValue(adminSession({ isAdmin: false }));

    await expect(
      requireAdminPermission(PERMISSIONS.ORG_VIEW),
    ).rejects.toMatchObject({ message: "UNAUTHORIZED", status: 401 });
  });

  it("throws 401 when admin not found in DB", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue(null);

    await expect(
      requireAdminPermission(PERMISSIONS.ORG_VIEW),
    ).rejects.toMatchObject({ message: "UNAUTHORIZED", status: 401 });
  });

  it("throws 401 when admin status is DECOMMISSIONED", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue({
      ...activeAdmin("OWNER"),
      status: "DECOMMISSIONED",
    });

    await expect(
      requireAdminPermission(PERMISSIONS.ORG_VIEW),
    ).rejects.toMatchObject({ message: "UNAUTHORIZED", status: 401 });
  });

  it("throws 403 with requiredPermission when permission denied", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue(activeAdmin("SUPPORT"));

    await expect(
      requireAdminPermission(PERMISSIONS.ADMIN_INVITE),
    ).rejects.toMatchObject({
      message: "FORBIDDEN",
      status: 403,
      requiredPermission: PERMISSIONS.ADMIN_INVITE,
    });
  });

  it("returns context when org-scoped role accesses assigned org", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue(
      activeAdmin("ACCOUNT_MANAGER", ["org-1", "org-2"]),
    );

    const ctx = await requireAdminPermission(PERMISSIONS.ORG_VIEW, "org-1");

    expect(ctx).toEqual({
      adminId: "admin-1",
      role: "ACCOUNT_MANAGER",
      assignedOrganizationIds: ["org-1", "org-2"],
    });
  });

  it("throws 403 when organizationId is an empty string", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue(activeAdmin("OWNER"));

    await expect(
      requireAdminPermission(PERMISSIONS.ORG_VIEW, ""),
    ).rejects.toMatchObject({
      message: "FORBIDDEN",
      status: 403,
    });
  });

  it("throws 403 when organizationId is whitespace-only", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue(activeAdmin("OWNER"));

    await expect(
      requireAdminPermission(PERMISSIONS.ORG_VIEW, "   "),
    ).rejects.toMatchObject({
      message: "FORBIDDEN",
      status: 403,
    });
  });

  it("throws 403 when org-scoped role accesses unassigned org", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue(
      activeAdmin("ACCOUNT_MANAGER", ["org-1"]),
    );

    await expect(
      requireAdminPermission(PERMISSIONS.ORG_VIEW, "org-99"),
    ).rejects.toMatchObject({
      message: "FORBIDDEN",
      status: 403,
      requiredPermission: PERMISSIONS.ORG_VIEW,
    });
  });

  it("uses select for minimal data transfer in DB query", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue(activeAdmin("OWNER"));

    await requireAdminPermission(PERMISSIONS.ORG_VIEW);

    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { id: "admin-1" },
      select: {
        id: true,
        role: true,
        adminRole: true,
        status: true,
        organizationAssignments: {
          select: { organizationId: true },
        },
      },
    });
  });
});

describe("requireAdminContext", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns context without checking permissions", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue(activeAdmin("SUPPORT", ["org-1"]));

    const ctx = await requireAdminContext();

    expect(ctx).toEqual({
      adminId: "admin-1",
      role: "SUPPORT",
      assignedOrganizationIds: ["org-1"],
    });
  });

  it("throws 401 when no session exists", async () => {
    mockGetSession.mockResolvedValue(null);

    await expect(requireAdminContext()).rejects.toMatchObject({
      message: "UNAUTHORIZED",
      status: 401,
    });
  });

  it("throws 401 when admin is decommissioned", async () => {
    mockGetSession.mockResolvedValue(adminSession());
    mockFindUnique.mockResolvedValue({
      ...activeAdmin("OWNER"),
      status: "DECOMMISSIONED",
    });

    await expect(requireAdminContext()).rejects.toMatchObject({
      message: "UNAUTHORIZED",
      status: 401,
    });
  });
});
