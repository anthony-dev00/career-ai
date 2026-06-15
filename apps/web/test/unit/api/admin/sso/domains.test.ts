import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockRequireAdminPermission = vi.fn().mockResolvedValue({
  adminId: "admin_1",
  role: "OWNER",
  assignedOrganizationIds: [],
});
vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: (...args: unknown[]) => mockRequireAdminPermission(...args),
  PERMISSIONS: { SSO_MANAGE: "sso.manage" },
}));

const mockProxyToAuth = vi.fn();
vi.mock("@/lib/admin/sso/auth-proxy", () => ({
  proxyToAuth: (...args: unknown[]) => mockProxyToAuth(...args),
}));

const mockSsoDomain = {
  findUnique: vi.fn(),
};
vi.mock("@/lib/prisma", () => ({
  prisma: { ssoDomain: mockSsoDomain },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireAdminPermission.mockResolvedValue({
    adminId: "admin_1",
    role: "OWNER",
    assignedOrganizationIds: [],
  });
});

// ---------------------------------------------------------------------------
// GET /api/admin/sso/domains
// ---------------------------------------------------------------------------

describe("GET /api/admin/sso/domains", () => {
  it("proxies to apps/auth with organizationId query param", async () => {
    const { GET } = await import("@/app/api/admin/sso/domains/route");

    const authResponse = new Response(
      JSON.stringify({ domains: [{ id: "dom_1", domain: "example.com" }] }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
    mockProxyToAuth.mockResolvedValueOnce(authResponse);

    const request = new NextRequest(
      "http://localhost/api/admin/sso/domains?organizationId=org_1",
    );
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.domains).toHaveLength(1);
    expect(mockRequireAdminPermission).toHaveBeenCalledWith("sso.manage", "org_1");
    expect(mockProxyToAuth).toHaveBeenCalledWith(
      "/api/domains?organizationId=org_1",
      { method: "GET" },
    );
  });

  it("returns 400 when organizationId is missing", async () => {
    const { GET } = await import("@/app/api/admin/sso/domains/route");

    const request = new NextRequest("http://localhost/api/admin/sso/domains");
    const response = await GET(request);

    expect(response.status).toBe(400);
    expect(mockProxyToAuth).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// POST /api/admin/sso/domains
// ---------------------------------------------------------------------------

describe("POST /api/admin/sso/domains", () => {
  it("proxies domain creation with body to apps/auth", async () => {
    const { POST } = await import("@/app/api/admin/sso/domains/route");

    const created = { id: "dom_new", domain: "new.example.com", organizationId: "org_1" };
    const authResponse = new Response(JSON.stringify(created), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
    mockProxyToAuth.mockResolvedValueOnce(authResponse);

    const request = new NextRequest("http://localhost/api/admin/sso/domains", {
      method: "POST",
      body: JSON.stringify({
        domain: "new.example.com",
        organizationId: "org_1",
        ssoConfigId: "cfg_1",
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.domain).toBe("new.example.com");
    expect(mockRequireAdminPermission).toHaveBeenCalledWith("sso.manage", "org_1");
    expect(mockProxyToAuth).toHaveBeenCalledWith("/api/domains", {
      method: "POST",
      body: { domain: "new.example.com", organizationId: "org_1", ssoConfigId: "cfg_1" },
    });
  });

  it("returns 400 when organizationId is missing from body", async () => {
    const { POST } = await import("@/app/api/admin/sso/domains/route");

    const request = new NextRequest("http://localhost/api/admin/sso/domains", {
      method: "POST",
      body: JSON.stringify({ domain: "example.com", ssoConfigId: "cfg_1" }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(mockProxyToAuth).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// POST /api/admin/sso/domains/[id]/verify
// ---------------------------------------------------------------------------

describe("POST /api/admin/sso/domains/[id]/verify", () => {
  it("looks up domain, checks RBAC, and proxies verify request", async () => {
    const { POST } = await import("@/app/api/admin/sso/domains/[id]/verify/route");

    mockSsoDomain.findUnique.mockResolvedValueOnce({
      id: "dom_1",
      organizationId: "org_1",
    });

    const authResponse = new Response(
      JSON.stringify({ status: "PENDING", token: "abc123" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
    mockProxyToAuth.mockResolvedValueOnce(authResponse);

    const request = new NextRequest(
      "http://localhost/api/admin/sso/domains/dom_1/verify",
      { method: "POST" },
    );
    const response = await POST(request, { params: Promise.resolve({ id: "dom_1" }) });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.status).toBe("PENDING");
    expect(mockSsoDomain.findUnique).toHaveBeenCalledWith({
      where: { id: "dom_1" },
      select: { organizationId: true },
    });
    expect(mockRequireAdminPermission).toHaveBeenCalledWith("sso.manage", "org_1");
    expect(mockProxyToAuth).toHaveBeenCalledWith("/api/domains/dom_1/verify", {
      method: "POST",
    });
  });

  it("returns 404 when domain does not exist", async () => {
    const { POST } = await import("@/app/api/admin/sso/domains/[id]/verify/route");

    mockSsoDomain.findUnique.mockResolvedValueOnce(null);

    const request = new NextRequest(
      "http://localhost/api/admin/sso/domains/bad_id/verify",
      { method: "POST" },
    );
    const response = await POST(request, { params: Promise.resolve({ id: "bad_id" }) });

    expect(response.status).toBe(404);
    expect(mockProxyToAuth).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/admin/sso/domains/[id]
// ---------------------------------------------------------------------------

describe("DELETE /api/admin/sso/domains/[id]", () => {
  it("looks up domain, checks RBAC, and proxies delete request", async () => {
    const { DELETE: deleteFn } = await import("@/app/api/admin/sso/domains/[id]/route");

    mockSsoDomain.findUnique.mockResolvedValueOnce({
      id: "dom_1",
      organizationId: "org_1",
    });

    const authResponse = new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
    mockProxyToAuth.mockResolvedValueOnce(authResponse);

    const request = new NextRequest(
      "http://localhost/api/admin/sso/domains/dom_1",
      { method: "DELETE" },
    );
    const response = await deleteFn(request, {
      params: Promise.resolve({ id: "dom_1" }),
    });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(mockSsoDomain.findUnique).toHaveBeenCalledWith({
      where: { id: "dom_1" },
      select: { organizationId: true },
    });
    expect(mockRequireAdminPermission).toHaveBeenCalledWith("sso.manage", "org_1");
    expect(mockProxyToAuth).toHaveBeenCalledWith("/api/domains/dom_1", {
      method: "DELETE",
    });
  });

  it("returns 404 when domain does not exist", async () => {
    const { DELETE: deleteFn } = await import("@/app/api/admin/sso/domains/[id]/route");

    mockSsoDomain.findUnique.mockResolvedValueOnce(null);

    const request = new NextRequest(
      "http://localhost/api/admin/sso/domains/bad_id",
      { method: "DELETE" },
    );
    const response = await deleteFn(request, {
      params: Promise.resolve({ id: "bad_id" }),
    });

    expect(response.status).toBe(404);
    expect(mockProxyToAuth).not.toHaveBeenCalled();
  });
});
