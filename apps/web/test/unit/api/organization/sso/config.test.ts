import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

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
  findMany: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
};
vi.mock("@/lib/prisma", () => ({
  prisma: { ssoConfig: mockSsoConfig },
}));

vi.mock("@/lib/sso/ba-mirror", () => ({
  mirrorSsoConfigToBaProvider: vi.fn().mockResolvedValue(undefined),
  syncSsoConfigDerivedColumns: vi.fn().mockResolvedValue(undefined),
  deleteBaProviderMirror: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn().mockResolvedValue({ correlationId: "test-corr-id" }),
  emitAdminAuditEvent: vi.fn().mockResolvedValue({ correlationId: "test-corr-id" }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/organization/sso/config", () => {
  it("returns 403 when caller is not ORG_ADMIN", async () => {
    const { GET } = await import("@/app/api/organization/sso/config/route");
    mockRequireOrgAdmin.mockRejectedValueOnce(new OrgAdminRequiredError());

    const response = await GET();
    expect(response.status).toBe(403);
    expect(mockSsoConfig.findMany).not.toHaveBeenCalled();
  });

  it("returns configs scoped to the session organizationId", async () => {
    const { GET } = await import("@/app/api/organization/sso/config/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoConfig.findMany.mockResolvedValueOnce([
      { id: "cfg_1", organizationId: "org_A", provider: "GOOGLE_OIDC", enabled: true },
    ]);

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.configs).toHaveLength(1);
    // ORG scope must come from session, not request.
    expect(mockSsoConfig.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: "org_A" } }),
    );
  });
});

describe("POST /api/organization/sso/config", () => {
  it("returns 403 when caller is not ORG_ADMIN", async () => {
    const { POST } = await import("@/app/api/organization/sso/config/route");
    mockRequireOrgAdmin.mockRejectedValueOnce(new OrgAdminRequiredError());

    const request = new NextRequest("http://localhost/api/organization/sso/config", {
      method: "POST",
      body: JSON.stringify({}),
    });
    const response = await POST(request);
    expect(response.status).toBe(403);
    expect(mockSsoConfig.create).not.toHaveBeenCalled();
  });

  it("ignores organizationId in body and force-scopes to session org", async () => {
    const { POST } = await import("@/app/api/organization/sso/config/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoConfig.create.mockResolvedValueOnce({
      id: "cfg_new",
      organizationId: "org_A",
      provider: "GOOGLE_OIDC",
      enabled: false,
    });

    const request = new NextRequest("http://localhost/api/organization/sso/config", {
      method: "POST",
      body: JSON.stringify({
        // Malicious — try to create a config in a different org.
        organizationId: "org_VICTIM",
        provider: "GOOGLE_OIDC",
        protocol: "OIDC",
        clientId: "google-client-id",
        clientSecret: "google-secret",
        issuerUrl: "https://accounts.google.com",
        provisioningMode: "AUTO_PROVISION",
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(200);

    // Confirm we wrote with the SESSION org, not the body org.
    const callArgs = mockSsoConfig.create.mock.calls[0][0];
    expect(callArgs.data.organizationId).toBe("org_A");
  });

  it("returns 400 for invalid payload (missing OIDC clientId)", async () => {
    const { POST } = await import("@/app/api/organization/sso/config/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });

    const request = new NextRequest("http://localhost/api/organization/sso/config", {
      method: "POST",
      body: JSON.stringify({
        provider: "GOOGLE_OIDC",
        protocol: "OIDC",
        // No clientId — should be rejected.
        issuerUrl: "https://accounts.google.com",
        provisioningMode: "AUTO_PROVISION",
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(mockSsoConfig.create).not.toHaveBeenCalled();
  });
});

describe("GET /api/organization/sso/config/[configId]", () => {
  it("returns 403 when accessing a config from a different org", async () => {
    const { GET } = await import("@/app/api/organization/sso/config/[configId]/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_VICTIM",
      organizationId: "org_VICTIM", // different org
      provider: "GOOGLE_OIDC",
      clientSecret: "should-not-leak",
    });

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ configId: "cfg_VICTIM" }),
    });
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.config).toBeUndefined();
  });

  it("returns 200 when ORG_ADMIN reads their own config", async () => {
    const { GET } = await import("@/app/api/organization/sso/config/[configId]/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_1",
      organizationId: "org_A",
      provider: "GOOGLE_OIDC",
      clientSecret: "secret-value",
      domainLinks: [],
      roleMappings: [],
      certificates: [],
      scimConfig: null,
    });

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ configId: "cfg_1" }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.config.id).toBe("cfg_1");
    // clientSecret must NEVER leave the server.
    expect(body.config.clientSecret).toBeUndefined();
  });

  it("returns 404 for nonexistent config", async () => {
    const { GET } = await import("@/app/api/organization/sso/config/[configId]/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce(null);

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ configId: "missing" }),
    });
    expect(response.status).toBe(404);
  });
});

describe("PUT /api/organization/sso/config/[configId]", () => {
  it("returns 403 when updating a config from a different org", async () => {
    const { PUT } = await import("@/app/api/organization/sso/config/[configId]/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_VICTIM",
      organizationId: "org_VICTIM",
      protocol: "OIDC",
      clientId: "x",
      issuerUrl: "https://acc.example",
    });

    const response = await PUT(
      new Request("http://localhost", {
        method: "PUT",
        body: JSON.stringify({ enabled: false }),
      }),
      { params: Promise.resolve({ configId: "cfg_VICTIM" }) },
    );
    expect(response.status).toBe(403);
    expect(mockSsoConfig.update).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/organization/sso/config/[configId]", () => {
  it("returns 403 when deleting a config from a different org", async () => {
    const { DELETE } = await import(
      "@/app/api/organization/sso/config/[configId]/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_VICTIM",
      organizationId: "org_VICTIM",
    });

    const response = await DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ configId: "cfg_VICTIM" }),
    });
    expect(response.status).toBe(403);
    expect(mockSsoConfig.delete).not.toHaveBeenCalled();
  });
});
