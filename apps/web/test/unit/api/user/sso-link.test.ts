import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockGetUser = vi.fn();
vi.mock("@/utils/auth", () => ({
  getUser: () => mockGetUser(),
}));

const mockPrisma = {
  user: { findUnique: vi.fn() },
  ssoConfig: { findFirst: vi.fn() },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
});

describe("GET /api/user/sso/link", () => {
  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });

    const { GET } = await import("@/app/api/user/sso/link/route");
    const request = new NextRequest("http://localhost/api/user/sso/link");
    const response = await GET(request);

    expect(response.status).toBe(401);
  });

  it("returns 404 when no SSO config found for org", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      activeOrganizationId: "org_1",
    });
    mockPrisma.ssoConfig.findFirst.mockResolvedValue(null);

    const { GET } = await import("@/app/api/user/sso/link/route");
    const request = new NextRequest("http://localhost/api/user/sso/link");
    const response = await GET(request);

    expect(response.status).toBe(404);
  });

  it("redirects through the SSO redirect handler with correct params", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      activeOrganizationId: "org_1",
    });
    mockPrisma.ssoConfig.findFirst.mockResolvedValue({
      id: "sso_1",
      provider: "GOOGLE_OIDC",
    });

    const { GET } = await import("@/app/api/user/sso/link/route");
    const request = new NextRequest("http://localhost/api/user/sso/link");
    const response = await GET(request);

    expect(response.status).toBe(302);
    const location = response.headers.get("Location");
    expect(location).not.toContain("ba-sso:");
    expect(location).not.toContain("ba-oauth2:");
    const redirect = new URL(location!);
    expect(redirect.pathname).toBe("/api/auth/sso/redirect");
    expect(redirect.searchParams.get("ssoConfigId")).toBe("sso_1");
    expect(redirect.searchParams.get("callbackPath")).toBe(
      "/dashboard?ssoLinked=true",
    );
  });

  it("uses ssoConfigId query param when provided", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      activeOrganizationId: "org_1",
    });
    mockPrisma.ssoConfig.findFirst.mockResolvedValue({
      id: "sso_2",
      provider: "MICROSOFT_OIDC",
    });

    const { GET } = await import("@/app/api/user/sso/link/route");
    const request = new NextRequest(
      "http://localhost/api/user/sso/link?ssoConfigId=sso_2",
    );
    const response = await GET(request);

    expect(response.status).toBe(302);
    expect(mockPrisma.ssoConfig.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: "sso_2" }),
      }),
    );
  });
});
