import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockGetUser = vi.fn();
vi.mock("@/utils/auth", () => ({
  getUser: () => mockGetUser(),
}));

const mockPrisma = {
  ssoIdentity: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
  },
  account: {
    findFirst: vi.fn(),
  },
  ssoConfig: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  organizationMember: {
    findMany: vi.fn(),
  },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/user/sso/identities", () => {
  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });

    const { GET } = await import("@/app/api/user/sso/identities/route");
    const response = await GET();

    expect(response.status).toBe(401);
  });

  it("returns list of linked identities", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.ssoIdentity.findMany.mockResolvedValue([
      {
        id: "ident_1",
        provider: "GOOGLE_OIDC",
        email: "user@school.edu",
        linkedAt: new Date("2026-01-15"),
        lastLoginAt: new Date("2026-04-10"),
      },
    ]);

    const { GET } = await import("@/app/api/user/sso/identities/route");
    const response = await GET();
    const data = await response.json();

    expect(data.identities).toHaveLength(1);
    expect(data.identities[0].provider).toBe("GOOGLE_OIDC");
  });
});

describe("DELETE /api/user/sso/identities/[id]", () => {
  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });

    const { DELETE } = await import(
      "@/app/api/user/sso/identities/[id]/route"
    );
    const request = new NextRequest(
      "http://localhost/api/user/sso/identities/ident_1",
      { method: "DELETE" },
    );
    const response = await DELETE(request, {
      params: Promise.resolve({ id: "ident_1" }),
    });

    expect(response.status).toBe(401);
  });

  it("returns 404 when identity does not belong to user", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.ssoIdentity.findUnique.mockResolvedValue(null);

    const { DELETE } = await import(
      "@/app/api/user/sso/identities/[id]/route"
    );
    const request = new NextRequest(
      "http://localhost/api/user/sso/identities/ident_wrong",
      { method: "DELETE" },
    );
    const response = await DELETE(request, {
      params: Promise.resolve({ id: "ident_wrong" }),
    });

    expect(response.status).toBe(404);
  });

  it("returns 403 when user has no password and tries to unlink", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.ssoIdentity.findUnique.mockResolvedValue({
      id: "ident_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValue(null);

    const { DELETE } = await import(
      "@/app/api/user/sso/identities/[id]/route"
    );
    const request = new NextRequest(
      "http://localhost/api/user/sso/identities/ident_1",
      { method: "DELETE" },
    );
    const response = await DELETE(request, {
      params: Promise.resolve({ id: "ident_1" }),
    });

    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toContain("password");
  });

  it("returns 403 when enforceSSO is on and this is the only identity for the provider", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.ssoIdentity.findUnique.mockResolvedValue({
      id: "ident_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValue({ id: "account_1" });
    // D2: route checks ALL ACTIVE memberships, not just activeOrganizationId
    mockPrisma.organizationMember.findMany.mockResolvedValue([
      { organizationId: "org_1" },
    ]);
    // Route uses findMany to get all enforced configs across user's orgs
    mockPrisma.ssoConfig.findMany.mockResolvedValue([
      { provider: "GOOGLE_OIDC" },
    ]);
    // Count of remaining identities for same provider (excluding this one) = 0
    mockPrisma.ssoIdentity.count.mockResolvedValue(0);

    const { DELETE } = await import(
      "@/app/api/user/sso/identities/[id]/route"
    );
    const request = new NextRequest(
      "http://localhost/api/user/sso/identities/ident_1",
      { method: "DELETE" },
    );
    const response = await DELETE(request, {
      params: Promise.resolve({ id: "ident_1" }),
    });

    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toContain("enforced");
  });

  it("successfully deletes identity when safe to do so", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.ssoIdentity.findUnique.mockResolvedValue({
      id: "ident_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValue({ id: "account_1" });
    mockPrisma.organizationMember.findMany.mockResolvedValue([
      { organizationId: "org_1" },
    ]);
    // No enforced SSO configs
    mockPrisma.ssoConfig.findMany.mockResolvedValue([]);
    mockPrisma.ssoIdentity.delete.mockResolvedValue({
      id: "ident_1",
    });

    const { DELETE } = await import(
      "@/app/api/user/sso/identities/[id]/route"
    );
    const request = new NextRequest(
      "http://localhost/api/user/sso/identities/ident_1",
      { method: "DELETE" },
    );
    const response = await DELETE(request, {
      params: Promise.resolve({ id: "ident_1" }),
    });

    expect(response.status).toBe(200);
    expect(mockPrisma.ssoIdentity.delete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "ident_1" } }),
    );
  });
});
