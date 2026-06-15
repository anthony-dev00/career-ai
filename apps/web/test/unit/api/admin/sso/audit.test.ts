import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockRequireAdminPermission = vi.fn().mockResolvedValue({
  adminId: "admin_1", role: "OWNER", assignedOrganizationIds: [],
});
vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: (...args: unknown[]) => mockRequireAdminPermission(...args),
  PERMISSIONS: { SSO_MANAGE: "sso.manage", AUDIT_VIEW: "audit.view" },
}));

const mockProxyToAuth = vi.fn();
vi.mock("@/lib/admin/sso/auth-proxy", () => ({
  proxyToAuth: (...args: unknown[]) => mockProxyToAuth(...args),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/admin/sso/audit", () => {
  it("proxies audit query with AUDIT_VIEW permission", async () => {
    const { GET } = await import("@/app/api/admin/sso/audit/route");

    mockProxyToAuth.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ logs: [{ id: "log_1", event: "SSO_LOGIN_SUCCESS" }], cursor: null }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const request = new NextRequest(
      "http://localhost/api/admin/sso/audit?organizationId=org_1&limit=25",
    );
    const response = await GET(request);
    const data = await response.json();

    expect(mockRequireAdminPermission).toHaveBeenCalledWith("audit.view", "org_1");
    expect(data.logs).toHaveLength(1);
  });

  it("returns 400 when organizationId missing", async () => {
    const { GET } = await import("@/app/api/admin/sso/audit/route");

    const request = new NextRequest("http://localhost/api/admin/sso/audit");
    const response = await GET(request);
    expect(response.status).toBe(400);
  });
});

describe("GET /api/admin/sso/audit/export", () => {
  it("proxies CSV export and streams response", async () => {
    const { GET } = await import("@/app/api/admin/sso/audit/export/route");

    const csvBody = "timestamp,event,user\n2026-04-12,SSO_LOGIN_SUCCESS,user_1";
    mockProxyToAuth.mockResolvedValueOnce(
      new Response(csvBody, {
        status: 200,
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": 'attachment; filename="access-report.csv"',
        },
      }),
    );

    const request = new NextRequest(
      "http://localhost/api/admin/sso/audit/export?organizationId=org_1&type=access",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv");
  });
});

describe("POST /api/admin/sso/break-glass", () => {
  it("proxies break-glass activation with SSO_MANAGE permission", async () => {
    const { POST } = await import("@/app/api/admin/sso/break-glass/route");

    mockProxyToAuth.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: true, orgId: "org_1", activeUntil: "2026-04-13T00:00:00Z" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const request = new NextRequest("http://localhost/api/admin/sso/break-glass", {
      method: "POST",
      body: JSON.stringify({ organizationId: "org_1", durationHours: 24, reason: "Emergency" }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(mockRequireAdminPermission).toHaveBeenCalledWith("sso.manage", "org_1");
  });

  it("returns 400 when orgId missing", async () => {
    const { POST } = await import("@/app/api/admin/sso/break-glass/route");

    const request = new NextRequest("http://localhost/api/admin/sso/break-glass", {
      method: "POST",
      body: JSON.stringify({}),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
  });
});

describe("DELETE /api/admin/sso/break-glass/:orgId", () => {
  it("proxies break-glass deactivation", async () => {
    const { DELETE: deleteFn } = await import("@/app/api/admin/sso/break-glass/[orgId]/route");

    mockProxyToAuth.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const request = new NextRequest("http://localhost/api/admin/sso/break-glass/org_1", {
      method: "DELETE",
    });
    const response = await deleteFn(request, { params: Promise.resolve({ orgId: "org_1" }) });

    expect(response.status).toBe(200);
    expect(mockRequireAdminPermission).toHaveBeenCalledWith("sso.manage", "org_1");
  });
});
