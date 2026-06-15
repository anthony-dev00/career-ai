import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockRequireOrgAdmin = vi.fn();
class OrgAdminRequiredError extends Error {
  status = 403;
  constructor() {
    super("FORBIDDEN");
    this.name = "OrgAdminRequiredError";
  }
}
vi.mock("@/lib/auth/require-org-admin", () => ({
  requireOrgAdmin: () => mockRequireOrgAdmin(),
  OrgAdminRequiredError,
}));

const mockSsoConfig = {
  findUnique: vi.fn(),
};
vi.mock("@/lib/prisma", () => ({
  prisma: { ssoConfig: mockSsoConfig },
}));

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function makeRequest() {
  return new Request("http://localhost/api/organization/sso/config/cfg_1/test", {
    method: "POST",
  });
}

describe("POST /api/organization/sso/config/[configId]/test", () => {
  it("returns 403 when caller is not ORG_ADMIN", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/test/route"
    );
    mockRequireOrgAdmin.mockRejectedValueOnce(new OrgAdminRequiredError());

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ configId: "cfg_1" }),
    });
    expect(response.status).toBe(403);
  });

  it("returns 404 when configId does not exist", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/test/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce(null);

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ configId: "cfg_missing" }),
    });
    expect(response.status).toBe(404);
  });

  it("returns 403 when configId belongs to a DIFFERENT org", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/test/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_VICTIM",
      organizationId: "org_VICTIM",
      protocol: "OIDC",
      issuerUrl: "https://accounts.google.com",
      idpMetadataUrl: null,
    });

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ configId: "cfg_VICTIM" }),
    });
    expect(response.status).toBe(403);
  });

  it("returns 200 ok=true for valid OIDC discovery", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/test/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_1",
      organizationId: "org_A",
      protocol: "OIDC",
      issuerUrl: "https://idp.example.com",
      idpMetadataUrl: null,
    });
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          issuer: "https://idp.example.com",
          authorization_endpoint: "https://idp.example.com/auth",
          token_endpoint: "https://idp.example.com/token",
          jwks_uri: "https://idp.example.com/jwks",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ configId: "cfg_1" }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.details.protocol).toBe("OIDC");
    expect(body.details.issuer).toBe("https://idp.example.com");
    expect((globalThis.fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0]).toBe(
      "https://idp.example.com/.well-known/openid-configuration",
    );
  });

  it("returns 400 ok=false when OIDC discovery URL 404s", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/test/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_1",
      organizationId: "org_A",
      protocol: "OIDC",
      issuerUrl: "https://idp.broken.example",
      idpMetadataUrl: null,
    });
    globalThis.fetch = vi.fn(
      async () => new Response("Not found", { status: 404 }),
    ) as unknown as typeof fetch;

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ configId: "cfg_1" }),
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/HTTP 404/);
  });

  it("returns 200 ok=true for valid SAML metadata", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/test/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_2",
      organizationId: "org_A",
      protocol: "SAML",
      issuerUrl: null,
      idpMetadataUrl: "https://idp.example.com/saml/metadata",
    });
    const samlXml = `<?xml version="1.0"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata"
                     entityID="https://idp.example.com">
  <md:IDPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol" />
</md:EntityDescriptor>`;
    globalThis.fetch = vi.fn(
      async () =>
        new Response(samlXml, {
          status: 200,
          headers: { "content-type": "application/xml" },
        }),
    ) as unknown as typeof fetch;

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ configId: "cfg_2" }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.details.protocol).toBe("SAML");
  });

  it("returns 400 when SAML metadata response does not contain EntityDescriptor", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/test/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_2",
      organizationId: "org_A",
      protocol: "SAML",
      issuerUrl: null,
      idpMetadataUrl: "https://idp.example.com/saml/metadata",
    });
    globalThis.fetch = vi.fn(
      async () =>
        new Response("<html>oops</html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
    ) as unknown as typeof fetch;

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ configId: "cfg_2" }),
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.ok).toBe(false);
  });

  it("returns 400 when OIDC config is missing issuerUrl", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/test/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_1",
      organizationId: "org_A",
      protocol: "OIDC",
      issuerUrl: null,
      idpMetadataUrl: null,
    });

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ configId: "cfg_1" }),
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.ok).toBe(false);
  });
});
