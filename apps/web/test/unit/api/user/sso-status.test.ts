import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
vi.mock("@/utils/auth", () => ({
  getUser: () => mockGetUser(),
}));

const mockPrisma = {
  user: { findUnique: vi.fn() },
  ssoConfig: { findMany: vi.fn() },
  ssoIdentity: { findMany: vi.fn() },
  account: { findMany: vi.fn() },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/user/sso/status", () => {
  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });

    const { GET } = await import("@/app/api/user/sso/status/route");
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it("returns ssoEnabled: false when user has no active org", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      activeOrganizationId: null,
    });

    const { GET } = await import("@/app/api/user/sso/status/route");
    const response = await GET();
    const data = await response.json();

    expect(data.ssoEnabled).toBe(false);
    expect(data.hasLinkedIdentity).toBe(false);
  });

  it("returns full SSO status when org has enabled SSO config", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      activeOrganizationId: "org_1",
    });
    mockPrisma.ssoConfig.findMany.mockResolvedValue([
      {
        id: "sso_1",
        provider: "GOOGLE_OIDC",
        enabled: true,
        enforceSSO: false,
        passwordFallback: true,
      },
    ]);
    mockPrisma.ssoIdentity.findMany.mockResolvedValue([]);
    mockPrisma.account.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/user/sso/status/route");
    const response = await GET();
    const data = await response.json();

    expect(data.ssoEnabled).toBe(true);
    expect(data.enforceSSO).toBe(false);
    expect(data.hasLinkedIdentity).toBe(false);
    expect(data.configs).toHaveLength(1);
    expect(data.configs[0].provider).toBe("GOOGLE_OIDC");
  });

  it("returns hasLinkedIdentity: true when user has SsoIdentity", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      activeOrganizationId: "org_1",
    });
    mockPrisma.ssoConfig.findMany.mockResolvedValue([
      {
        id: "sso_1",
        provider: "GOOGLE_OIDC",
        enabled: true,
        enforceSSO: true,
        passwordFallback: false,
      },
    ]);
    mockPrisma.ssoIdentity.findMany.mockResolvedValue([
      { id: "ident_1", provider: "GOOGLE_OIDC", email: "user@school.edu" },
    ]);
    mockPrisma.account.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/user/sso/status/route");
    const response = await GET();
    const data = await response.json();

    expect(data.ssoEnabled).toBe(true);
    expect(data.enforceSSO).toBe(true);
    expect(data.hasLinkedIdentity).toBe(true);
  });

  it("returns hasLinkedIdentity: true for an OIDC better-auth Account link", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      activeOrganizationId: "org_1",
    });
    mockPrisma.ssoConfig.findMany.mockResolvedValue([
      {
        id: "sso_google",
        provider: "GOOGLE_OIDC",
        enabled: true,
        enforceSSO: true,
        passwordFallback: false,
      },
    ]);
    mockPrisma.ssoIdentity.findMany.mockResolvedValue([]);
    mockPrisma.account.findMany.mockResolvedValue([{ id: "acct_1" }]);

    const { GET } = await import("@/app/api/user/sso/status/route");
    const response = await GET();
    const data = await response.json();

    expect(mockPrisma.account.findMany).toHaveBeenCalledWith({
      where: {
        userId: "user_1",
        providerId: { in: ["sso_google"] },
      },
      select: { id: true },
    });
    expect(data.ssoEnabled).toBe(true);
    expect(data.enforceSSO).toBe(true);
    expect(data.hasLinkedIdentity).toBe(true);
  });

  it("returns enforceSSO: true when any config has enforceSSO on", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      activeOrganizationId: "org_1",
    });
    mockPrisma.ssoConfig.findMany.mockResolvedValue([
      {
        id: "sso_1",
        provider: "GOOGLE_OIDC",
        enabled: true,
        enforceSSO: false,
        passwordFallback: true,
      },
      {
        id: "sso_2",
        provider: "MICROSOFT_OIDC",
        enabled: true,
        enforceSSO: true,
        passwordFallback: false,
      },
    ]);
    mockPrisma.ssoIdentity.findMany.mockResolvedValue([]);
    mockPrisma.account.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/user/sso/status/route");
    const response = await GET();
    const data = await response.json();

    expect(data.enforceSSO).toBe(true);
    expect(data.configs).toHaveLength(2);
  });
});
