import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRequireOrgAdmin = vi.fn();
class OrgAdminRequiredError extends Error {
  status = 403;
  constructor() {
    super("FORBIDDEN");
  }
}
vi.mock("@/lib/auth/require-org-admin", () => ({
  requireOrgAdmin: () => mockRequireOrgAdmin(),
  OrgAdminRequiredError,
}));

const mockProxy = vi.fn();
vi.mock("@/lib/admin/sso/auth-proxy", () => ({
  proxyToAuth: (...args: unknown[]) => mockProxy(...args),
}));

const mockSsoDomain = { findUnique: vi.fn() };
vi.mock("@/lib/prisma", () => ({
  prisma: { ssoDomain: mockSsoDomain },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/api/organization/sso/domains", () => {
  it("GET returns 403 without ORG_ADMIN", async () => {
    const { GET } = await import("@/app/api/organization/sso/domains/route");
    mockRequireOrgAdmin.mockRejectedValueOnce(new OrgAdminRequiredError());

    const response = await GET();
    expect(response.status).toBe(403);
    expect(mockProxy).not.toHaveBeenCalled();
  });

  it("GET passes the session organizationId (not query param) upstream", async () => {
    const { GET } = await import("@/app/api/organization/sso/domains/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockProxy.mockResolvedValueOnce({
      json: async () => ({ domains: [] }),
      status: 200,
    });

    await GET();

    expect(mockProxy).toHaveBeenCalledWith(
      expect.stringContaining("organizationId=org_A"),
      { method: "GET" },
    );
  });

  it("POST overrides body's organizationId with session organizationId", async () => {
    const { POST } = await import("@/app/api/organization/sso/domains/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockProxy.mockResolvedValueOnce({
      json: async () => ({ ok: true }),
      status: 200,
    });

    await POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          domain: "evil.example",
          // Malicious — try to claim a domain for a different org.
          organizationId: "org_VICTIM",
          ssoConfigId: "cfg_1",
        }),
      }),
    );

    const callArgs = mockProxy.mock.calls[0];
    expect(callArgs[0]).toBe("/api/domains");
    expect(callArgs[1].body.organizationId).toBe("org_A");
  });

  it("DELETE returns 403 when domain belongs to a different org", async () => {
    const { DELETE } = await import(
      "@/app/api/organization/sso/domains/[id]/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoDomain.findUnique.mockResolvedValueOnce({
      organizationId: "org_VICTIM",
    });

    const response = await DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "dom_1" }),
    });
    expect(response.status).toBe(403);
    expect(mockProxy).not.toHaveBeenCalled();
  });

  it("DELETE returns 200 when domain belongs to caller's org", async () => {
    const { DELETE } = await import(
      "@/app/api/organization/sso/domains/[id]/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoDomain.findUnique.mockResolvedValueOnce({ organizationId: "org_A" });
    mockProxy.mockResolvedValueOnce({
      json: async () => ({ ok: true }),
      status: 200,
    });

    const response = await DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "dom_1" }),
    });
    expect(response.status).toBe(200);
    expect(mockProxy).toHaveBeenCalledWith("/api/domains/dom_1", {
      method: "DELETE",
    });
  });

  it("verify returns 403 cross-org", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/domains/[id]/verify/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoDomain.findUnique.mockResolvedValueOnce({
      organizationId: "org_VICTIM",
    });

    const response = await POST(new Request("http://localhost"), {
      params: Promise.resolve({ id: "dom_VICTIM" }),
    });
    expect(response.status).toBe(403);
    expect(mockProxy).not.toHaveBeenCalled();
  });
});
