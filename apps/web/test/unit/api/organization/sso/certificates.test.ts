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

const mockUpload = vi.fn();
const mockGetActive = vi.fn();
const mockRemove = vi.fn();
vi.mock("@/lib/sso/certificate-ops", () => ({
  uploadCertificate: (...args: unknown[]) => mockUpload(...args),
  getActiveCertificates: (...args: unknown[]) => mockGetActive(...args),
  removeCertificate: (...args: unknown[]) => mockRemove(...args),
}));

const mockPrisma = {
  ssoConfig: { findUnique: vi.fn() },
  ssoCertificate: { findUnique: vi.fn() },
};
vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/api/organization/sso/config/[configId]/certificates", () => {
  it("GET returns 403 cross-org", async () => {
    const { GET } = await import(
      "@/app/api/organization/sso/config/[configId]/certificates/route"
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
    expect(mockGetActive).not.toHaveBeenCalled();
  });

  it("POST uploads via certificate-ops when caller owns the config", async () => {
    const { POST } = await import(
      "@/app/api/organization/sso/config/[configId]/certificates/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoConfig.findUnique.mockResolvedValueOnce({
      organizationId: "org_A",
    });
    mockUpload.mockResolvedValueOnce({
      id: "cert_new",
      fingerprint: "abc",
      expiresAt: new Date("2099-01-01"),
    });

    const response = await POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          certificate: "-----BEGIN CERTIFICATE-----...",
          isPrimary: true,
        }),
      }),
      { params: Promise.resolve({ configId: "cfg_1" }) },
    );
    expect(response.status).toBe(201);
    expect(mockUpload).toHaveBeenCalledWith(
      "cfg_1",
      "-----BEGIN CERTIFICATE-----...",
      true,
    );
  });
});

describe("/api/organization/sso/certificates/[id]", () => {
  it("DELETE returns 403 when cert belongs to a different org", async () => {
    const { DELETE } = await import(
      "@/app/api/organization/sso/certificates/[id]/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoCertificate.findUnique.mockResolvedValueOnce({
      ssoConfig: { organizationId: "org_VICTIM" },
    });

    const response = await DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "cert_VICTIM" }),
    });
    expect(response.status).toBe(403);
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("DELETE removes via certificate-ops when caller owns the cert", async () => {
    const { DELETE } = await import(
      "@/app/api/organization/sso/certificates/[id]/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u1",
      organizationId: "org_A",
    });
    mockPrisma.ssoCertificate.findUnique.mockResolvedValueOnce({
      ssoConfig: { organizationId: "org_A" },
    });
    mockRemove.mockResolvedValueOnce(undefined);

    const response = await DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "cert_1" }),
    });
    expect(response.status).toBe(200);
    expect(mockRemove).toHaveBeenCalledWith("cert_1");
  });
});
