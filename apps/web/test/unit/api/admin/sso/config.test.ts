import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockRequireAdminPermission = vi.fn();
vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: (...args: unknown[]) =>
    mockRequireAdminPermission(...args),
  PERMISSIONS: { SSO_MANAGE: "sso.manage" },
}));

const mockEmitAuditEvent = vi.fn();
vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: (...args: unknown[]) => mockEmitAuditEvent(...args),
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

const mockMirrorSsoConfigToBaProvider = vi.fn();
const mockDeleteBaProviderMirror = vi.fn();
vi.mock("@/lib/sso/ba-mirror", () => ({
  mirrorSsoConfigToBaProvider: (...args: unknown[]) =>
    mockMirrorSsoConfigToBaProvider(...args),
  deleteBaProviderMirror: (...args: unknown[]) =>
    mockDeleteBaProviderMirror(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireAdminPermission.mockResolvedValue({
    adminId: "admin_1",
    role: "OWNER",
    assignedOrganizationIds: [],
  });
  mockEmitAuditEvent.mockResolvedValue(undefined);
  mockMirrorSsoConfigToBaProvider.mockResolvedValue(undefined);
  mockDeleteBaProviderMirror.mockResolvedValue(undefined);
});

describe("GET /api/admin/sso/config", () => {
  it("requires organizationId and checks SSO manage permission", async () => {
    const { GET } = await import("@/app/api/admin/sso/config/route");
    mockSsoConfig.findMany.mockResolvedValueOnce([]);

    const request = new NextRequest(
      "http://localhost/api/admin/sso/config?organizationId=org_1",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(mockRequireAdminPermission).toHaveBeenCalledWith(
      "sso.manage",
      "org_1",
    );
    expect(mockSsoConfig.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: "org_1" } }),
    );
  });

  it("returns 400 when organizationId is missing", async () => {
    const { GET } = await import("@/app/api/admin/sso/config/route");

    const response = await GET(
      new NextRequest("http://localhost/api/admin/sso/config"),
    );

    expect(response.status).toBe(400);
    expect(mockRequireAdminPermission).not.toHaveBeenCalled();
    expect(mockSsoConfig.findMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/sso/config", () => {
  it("creates an SSO config in the requested organization and hides secrets", async () => {
    const { POST } = await import("@/app/api/admin/sso/config/route");
    mockSsoConfig.create.mockResolvedValueOnce({
      id: "cfg_1",
      organizationId: "org_1",
      provider: "GOOGLE_OIDC",
      protocol: "OIDC",
      clientId: "client_1",
      clientSecret: "secret_1",
      issuerUrl: "https://accounts.google.com",
    });

    const response = await POST(
      new NextRequest("http://localhost/api/admin/sso/config", {
        method: "POST",
        body: JSON.stringify({
          organizationId: "org_1",
          provider: "GOOGLE_OIDC",
          protocol: "OIDC",
          clientId: "client_1",
          clientSecret: "secret_1",
          issuerUrl: "https://accounts.google.com",
          provisioningMode: "INVITE_REQUIRED",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockRequireAdminPermission).toHaveBeenCalledWith(
      "sso.manage",
      "org_1",
    );
    expect(mockSsoConfig.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: "org_1" }),
    });
    expect(mockMirrorSsoConfigToBaProvider).toHaveBeenCalledWith("cfg_1");
    expect(mockEmitAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "SSO_CONFIG_CREATED",
        organizationId: "org_1",
        actorId: "admin_1",
      }),
    );
    expect(body.config.clientSecret).toBeUndefined();
  });

  it("returns 400 when organizationId is missing from the body", async () => {
    const { POST } = await import("@/app/api/admin/sso/config/route");

    const response = await POST(
      new NextRequest("http://localhost/api/admin/sso/config", {
        method: "POST",
        body: JSON.stringify({
          provider: "GOOGLE_OIDC",
          protocol: "OIDC",
          clientId: "client_1",
          issuerUrl: "https://accounts.google.com",
          provisioningMode: "INVITE_REQUIRED",
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mockRequireAdminPermission).not.toHaveBeenCalled();
    expect(mockSsoConfig.create).not.toHaveBeenCalled();
  });
});

describe("PUT /api/admin/sso/config/[configId]", () => {
  it("looks up the config org before checking permission and updating", async () => {
    const { PUT } = await import("@/app/api/admin/sso/config/[configId]/route");
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_1",
      organizationId: "org_1",
      protocol: "OIDC",
      clientId: "client_1",
      issuerUrl: "https://accounts.google.com",
    });
    mockSsoConfig.update.mockResolvedValueOnce({
      id: "cfg_1",
      organizationId: "org_1",
      provider: "GOOGLE_OIDC",
      protocol: "OIDC",
      clientId: "client_2",
      issuerUrl: "https://accounts.google.com",
      clientSecret: "secret_1",
    });

    const response = await PUT(
      new NextRequest("http://localhost/api/admin/sso/config/cfg_1", {
        method: "PUT",
        body: JSON.stringify({ clientId: "client_2" }),
      }),
      { params: Promise.resolve({ configId: "cfg_1" }) },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockSsoConfig.findUnique).toHaveBeenCalledWith({
      where: { id: "cfg_1" },
    });
    expect(mockRequireAdminPermission).toHaveBeenCalledWith(
      "sso.manage",
      "org_1",
    );
    expect(mockSsoConfig.update).toHaveBeenCalledWith({
      where: { id: "cfg_1" },
      data: { clientId: "client_2" },
    });
    expect(mockMirrorSsoConfigToBaProvider).toHaveBeenCalledWith("cfg_1");
    expect(body.config.clientSecret).toBeUndefined();
  });
});

describe("DELETE /api/admin/sso/config/[configId]", () => {
  it("looks up the config org before checking permission and deleting", async () => {
    const { DELETE } = await import(
      "@/app/api/admin/sso/config/[configId]/route"
    );
    mockSsoConfig.findUnique.mockResolvedValueOnce({
      id: "cfg_1",
      organizationId: "org_1",
      provider: "GOOGLE_OIDC",
    });

    const response = await DELETE(
      new NextRequest("http://localhost/api/admin/sso/config/cfg_1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ configId: "cfg_1" }) },
    );

    expect(response.status).toBe(200);
    expect(mockRequireAdminPermission).toHaveBeenCalledWith(
      "sso.manage",
      "org_1",
    );
    expect(mockSsoConfig.delete).toHaveBeenCalledWith({
      where: { id: "cfg_1" },
    });
    expect(mockDeleteBaProviderMirror).toHaveBeenCalledWith("cfg_1");
  });
});
