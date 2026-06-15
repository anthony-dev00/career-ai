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

const mockPrisma = {
  ssoConfig: { findUnique: vi.fn() },
  ssoRoleMapping: {
    create: vi.fn(),
    delete: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
};
vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/api/organization/sso/config/[configId]/role-mappings", () => {
  it("GET returns 403 cross-org", async () => {
    const { GET } = await import(
      "@/app/api/organization/sso/config/[configId]/role-mappings/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoConfig.findUnique.mockResolvedValueOnce({
      organizationId: "org_VICTIM",
    });

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ configId: "cfg_VICTIM" }),
    });
    expect(response.status).toBe(403);
    expect(mockPrisma.ssoRoleMapping.findMany).not.toHaveBeenCalled();
  });

  it("GET lists mappings in evaluation order", async () => {
    const { GET } = await import(
      "@/app/api/organization/sso/config/[configId]/role-mappings/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoConfig.findUnique.mockResolvedValueOnce({
      organizationId: "org_A",
    });
    mockPrisma.ssoRoleMapping.findMany.mockResolvedValueOnce([{ id: "rm_1" }]);

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ configId: "cfg_1" }),
    });
    expect(response.status).toBe(200);
    expect(mockPrisma.ssoRoleMapping.findMany).toHaveBeenCalledWith({
      where: { ssoConfigId: "cfg_1" },
      orderBy: [{ priority: "desc" }, { id: "asc" }],
    });
  });

  it("POST creates a mapping when ORG_ADMIN owns the config", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/role-mappings/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoConfig.findUnique.mockResolvedValueOnce({
      organizationId: "org_A",
    });
    mockPrisma.ssoRoleMapping.create.mockResolvedValueOnce({
      id: "rm_new",
      ssoConfigId: "cfg_1",
      attribute: "groups",
      operator: "EQUALS",
      value: "admins",
      role: "TEACHER",
      priority: 10,
    });

    const response = await POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          attribute: "groups",
          operator: "EQUALS",
          value: "admins",
          role: "TEACHER",
          priority: 10,
        }),
      }),
      { params: Promise.resolve({ configId: "cfg_1" }) },
    );
    expect(response.status).toBe(201);
    expect(mockPrisma.ssoRoleMapping.create).toHaveBeenCalledWith({
      data: {
        ssoConfigId: "cfg_1",
        attribute: "groups",
        operator: "EQUALS",
        value: "admins",
        role: "TEACHER",
        priority: 10,
      },
    });
  });
});

describe("/api/organization/sso/role-mappings/[id]", () => {
  it("PUT returns 403 cross-org", async () => {
    const { PUT } = await import(
      "@/app/api/organization/sso/role-mappings/[id]/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoRoleMapping.findUnique.mockResolvedValueOnce({
      ssoConfig: { organizationId: "org_VICTIM" },
    });

    const response = await PUT(
      new Request("http://localhost", { method: "PUT", body: "{}" }),
      { params: Promise.resolve({ id: "rm_VICTIM" }) },
    );
    expect(response.status).toBe(403);
  });

  it("PUT updates an owned mapping", async () => {
    const { PUT } = await import(
      "@/app/api/organization/sso/role-mappings/[id]/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoRoleMapping.findUnique.mockResolvedValueOnce({
      ssoConfig: { organizationId: "org_A" },
    });
    mockPrisma.ssoRoleMapping.update.mockResolvedValueOnce({
      id: "rm_1",
      role: "ORG_ADMIN",
    });

    const response = await PUT(
      new Request("http://localhost", {
        method: "PUT",
        body: JSON.stringify({ role: "ORG_ADMIN" }),
      }),
      { params: Promise.resolve({ id: "rm_1" }) },
    );
    expect(response.status).toBe(200);
    expect(mockPrisma.ssoRoleMapping.update).toHaveBeenCalledWith({
      where: { id: "rm_1" },
      data: { role: "ORG_ADMIN" },
    });
  });

  it("DELETE returns 404 for missing mapping", async () => {
    const { DELETE } = await import(
      "@/app/api/organization/sso/role-mappings/[id]/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoRoleMapping.findUnique.mockResolvedValueOnce(null);

    const response = await DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "missing" }),
    });
    expect(response.status).toBe(404);
  });

  it("DELETE removes an owned mapping", async () => {
    const { DELETE } = await import(
      "@/app/api/organization/sso/role-mappings/[id]/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoRoleMapping.findUnique.mockResolvedValueOnce({
      ssoConfig: { organizationId: "org_A" },
    });
    mockPrisma.ssoRoleMapping.delete.mockResolvedValueOnce({ id: "rm_1" });

    const response = await DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "rm_1" }),
    });
    expect(response.status).toBe(200);
    expect(mockPrisma.ssoRoleMapping.delete).toHaveBeenCalledWith({
      where: { id: "rm_1" },
    });
  });
});
