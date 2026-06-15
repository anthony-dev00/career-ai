import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
vi.mock("@/utils/auth", () => ({
  getUser: (...args: unknown[]) => mockGetUser(...args),
}));

const mockPrisma = {
  ssoIdentity: {
    findUnique: vi.fn(),
    count: vi.fn(),
    delete: vi.fn(),
  },
  account: { findFirst: vi.fn() },
  ssoConfig: { findFirst: vi.fn(), findMany: vi.fn() },
  organizationMember: { findMany: vi.fn() },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockGetUser.mockResolvedValue({ userId: "user_1" });
});

async function callDelete(identityId: string) {
  const { DELETE } = await import(
    "@/app/api/user/sso/identities/[id]/route"
  );
  const request = new Request(
    `http://localhost:3000/api/user/sso/identities/${identityId}`,
    { method: "DELETE" },
  );
  return DELETE(request, { params: Promise.resolve({ id: identityId }) });
}

describe("DELETE /api/user/sso/identities/[id]", () => {
  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({ userId: null });
    const response = await callDelete("identity_1");
    expect(response.status).toBe(401);
  });

  it("returns 404 when identity does not belong to user", async () => {
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce({
      id: "identity_1",
      userId: "some_other_user",
      provider: "GOOGLE_OIDC",
    });
    const response = await callDelete("identity_1");
    expect(response.status).toBe(404);
    expect(mockPrisma.ssoIdentity.delete).not.toHaveBeenCalled();
  });

  it("returns 404 when identity does not exist", async () => {
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce(null);
    const response = await callDelete("identity_1");
    expect(response.status).toBe(404);
  });

  it("returns 403 when user has no password fallback", async () => {
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce({
      id: "identity_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValueOnce(null);
    const response = await callDelete("identity_1");
    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toMatch(/must set a password/i);
    expect(mockPrisma.ssoIdentity.delete).not.toHaveBeenCalled();
  });

  it("returns 403 when org enforces SSO and this is the only identity for the provider", async () => {
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce({
      id: "identity_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValueOnce({ id: "account_1" });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    // Route uses findMany to get enforced providers across all user's orgs
    mockPrisma.ssoConfig.findMany.mockResolvedValueOnce([
      { provider: "GOOGLE_OIDC" },
    ]);
    // No remaining identities for same provider (excluding this one)
    mockPrisma.ssoIdentity.count.mockResolvedValueOnce(0);
    const response = await callDelete("identity_1");
    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toMatch(/SSO is enforced/i);
    expect(mockPrisma.ssoIdentity.delete).not.toHaveBeenCalled();
  });

  it("allows delete when enforced SSO but other identities exist for the provider", async () => {
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce({
      id: "identity_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValueOnce({ id: "account_1" });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    mockPrisma.ssoConfig.findMany.mockResolvedValueOnce([
      { provider: "GOOGLE_OIDC" },
    ]);
    // 1 remaining identity for same provider after removing this one
    mockPrisma.ssoIdentity.count.mockResolvedValueOnce(1);
    mockPrisma.ssoIdentity.delete.mockResolvedValueOnce({ id: "identity_1" });

    const response = await callDelete("identity_1");
    expect(response.status).toBe(200);
    expect(mockPrisma.ssoIdentity.delete).toHaveBeenCalledWith({
      where: { id: "identity_1" },
    });
  });

  it("allows delete when identity provider is not enforced by org", async () => {
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce({
      id: "identity_1",
      userId: "user_1",
      provider: "MICROSOFT_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValueOnce({ id: "account_1" });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    // Org enforces Google, but user is deleting a Microsoft identity
    mockPrisma.ssoConfig.findMany.mockResolvedValueOnce([
      { provider: "GOOGLE_OIDC" },
    ]);
    mockPrisma.ssoIdentity.delete.mockResolvedValueOnce({ id: "identity_1" });

    const response = await callDelete("identity_1");
    expect(response.status).toBe(200);
    // count should NOT be called since provider doesn't match enforced set
    expect(mockPrisma.ssoIdentity.count).not.toHaveBeenCalled();
  });

  it("allows delete on success path with a Better Auth password account", async () => {
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce({
      id: "identity_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValueOnce({ id: "account_1" });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    // No enforced SSO configs
    mockPrisma.ssoConfig.findMany.mockResolvedValueOnce([]);
    mockPrisma.ssoIdentity.delete.mockResolvedValueOnce({ id: "identity_1" });

    const response = await callDelete("identity_1");
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(mockPrisma.account.findFirst).toHaveBeenCalledWith({
      where: {
        userId: "user_1",
        providerId: "credential",
        password: { not: null },
      },
      select: { id: true },
    });
  });

  it("allows delete when user has no organization memberships", async () => {
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce({
      id: "identity_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValueOnce({ id: "account_1" });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);
    mockPrisma.ssoIdentity.delete.mockResolvedValueOnce({ id: "identity_1" });

    const response = await callDelete("identity_1");
    expect(response.status).toBe(200);
    expect(mockPrisma.ssoConfig.findMany).not.toHaveBeenCalled();
  });

  it("D2: blocks delete when a non-active org enforces SSO via this provider", async () => {
    // Regression test: previously the route checked only activeOrganizationId,
    // letting users delete identities required by their other orgs. Now the
    // check spans every active membership.
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce({
      id: "identity_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValueOnce({ id: "account_1" });
    // User belongs to two orgs — active is org_1 (no enforcement),
    // background is org_2 (enforces Google SSO).
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
      { organizationId: "org_2" },
    ]);
    mockPrisma.ssoConfig.findMany.mockResolvedValueOnce([
      { provider: "GOOGLE_OIDC" }, // enforced by org_2
    ]);
    mockPrisma.ssoIdentity.count.mockResolvedValueOnce(0);

    const response = await callDelete("identity_1");
    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toMatch(/SSO is enforced/i);
    expect(mockPrisma.ssoIdentity.delete).not.toHaveBeenCalled();
    // Confirm findMany received the full membership list
    expect(mockPrisma.ssoConfig.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: { in: ["org_1", "org_2"] },
        }),
      }),
    );
  });

  it("D2: filters suspended memberships out of the SSO-enforcement check", async () => {
    // Regression test: a suspended-but-ACTIVE membership must not block an
    // unlink — the user can't sign in to that org anyway, so blocking would
    // be over-conservative. Verifies the prisma `findMany` includes
    // `suspended: false` and that the route therefore allows the delete when
    // the only enforced org is one the user is suspended from.
    mockPrisma.ssoIdentity.findUnique.mockResolvedValueOnce({
      id: "identity_1",
      userId: "user_1",
      provider: "GOOGLE_OIDC",
    });
    mockPrisma.account.findFirst.mockResolvedValueOnce({ id: "account_1" });
    // The mock returns only the non-suspended org because the WHERE filter
    // excludes suspended ones — in production Postgres applies the predicate.
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_active" },
    ]);
    mockPrisma.ssoConfig.findMany.mockResolvedValueOnce([]);
    mockPrisma.ssoIdentity.delete.mockResolvedValueOnce({ id: "identity_1" });

    const response = await callDelete("identity_1");
    expect(response.status).toBe(200);

    // Verify the WHERE clause shipped to prisma includes the suspended filter
    expect(mockPrisma.organizationMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: "user_1",
          status: "ACTIVE",
          suspended: false,
        }),
      }),
    );
  });
});
