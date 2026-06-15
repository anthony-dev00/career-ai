/**
 * Unit tests for the soft-deprecated `/api/organization/sso/audit`.
 *
 * Phase 5 of the audit-logs rework moved this endpoint onto the unified
 * `/api/organization/audit` feed. This file now only verifies the
 * delegate's contract:
 *
 *   - 403 still propagates from `requireOrgAdmin` (via the canonical handler).
 *   - The forwarded request always carries `category=sso` so callers using
 *     the deprecated route get an SSO-only view by default.
 *   - Any caller-supplied `category` is overridden (the delegate locks the
 *     filter rather than honouring an arbitrary param — the unified route
 *     is the way to ask for other categories).
 *
 * The export-CSV route is exercised separately in its own file (it still
 * proxies to apps/auth, so its test setup hasn't changed).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCanonicalGet = vi.fn();

vi.mock("../../../../../src/app/api/organization/audit/route", () => ({
  GET: (...args: unknown[]) => mockCanonicalGet(...args),
}));

class OrgAdminRequiredError extends Error {
  status = 403;
  constructor() {
    super("FORBIDDEN");
  }
}

const mockProxy = vi.fn();
vi.mock("@/lib/admin/sso/auth-proxy", () => ({
  proxyToAuth: (...args: unknown[]) => mockProxy(...args),
}));

vi.mock("@/lib/auth/require-org-admin", () => ({
  requireOrgAdmin: vi.fn(),
  OrgAdminRequiredError,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/organization/sso/audit (delegate)", () => {
  it("forwards to canonical handler with category=sso", async () => {
    mockCanonicalGet.mockResolvedValueOnce(
      new Response(JSON.stringify({ entries: [], pagination: {} }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const { GET } = await import("@/app/api/organization/sso/audit/route");
    const res = await GET(
      new Request("http://localhost/api/organization/sso/audit?limit=50"),
    );
    expect(res.status).toBe(200);

    const forwarded = mockCanonicalGet.mock.calls[0][0] as Request;
    const url = new URL(forwarded.url);
    expect(url.pathname).toBe("/api/organization/audit");
    expect(url.searchParams.get("category")).toBe("sso");
    expect(url.searchParams.get("limit")).toBe("50");
  });

  it("overrides any caller-supplied category with sso", async () => {
    mockCanonicalGet.mockResolvedValueOnce(
      new Response("{}", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const { GET } = await import("@/app/api/organization/sso/audit/route");
    await GET(
      new Request(
        "http://localhost/api/organization/sso/audit?category=auth",
      ),
    );

    const forwarded = mockCanonicalGet.mock.calls[0][0] as Request;
    expect(new URL(forwarded.url).searchParams.get("category")).toBe("sso");
  });

  it("propagates 403 when caller is not ORG_ADMIN", async () => {
    mockCanonicalGet.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }),
    );

    const { GET } = await import("@/app/api/organization/sso/audit/route");
    const res = await GET(
      new Request("http://localhost/api/organization/sso/audit"),
    );
    expect(res.status).toBe(403);
  });
});

describe("GET /api/organization/sso/audit/export", () => {
  it("returns 403 without ORG_ADMIN", async () => {
    const { requireOrgAdmin } = await import(
      "@/lib/auth/require-org-admin"
    );
    vi.mocked(requireOrgAdmin).mockRejectedValueOnce(
      new OrgAdminRequiredError(),
    );

    const { GET } = await import(
      "@/app/api/organization/sso/audit/export/route"
    );
    const response = await GET(new Request("http://localhost"));
    expect(response.status).toBe(403);
  });

  it("force-scopes export to session orgId", async () => {
    const { requireOrgAdmin } = await import(
      "@/lib/auth/require-org-admin"
    );
    vi.mocked(requireOrgAdmin).mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockProxy.mockResolvedValueOnce({
      body: null,
      status: 200,
      headers: new Headers({
        "Content-Type": "text/csv",
        "Content-Disposition": "attachment; filename=export.csv",
      }),
    });

    const { GET } = await import(
      "@/app/api/organization/sso/audit/export/route"
    );
    await GET(
      new Request(
        "http://localhost/api/organization/sso/audit/export?organizationId=org_VICTIM&type=access",
      ),
    );

    const upstreamUrl = mockProxy.mock.calls[0][0] as string;
    expect(upstreamUrl).toContain("organizationId=org_A");
    expect(upstreamUrl).not.toContain("organizationId=org_VICTIM");
    expect(upstreamUrl).toContain("type=access");
  });
});
