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

const mockOrganizationMember = {
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  count: vi.fn(),
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    organizationMember: mockOrganizationMember,
    // The route uses `prisma.$transaction(async tx => …)`. Pass the same
    // mock as `tx` so individual `tx.organizationMember.*` calls land on
    // the per-method vi.fn() instances and assertions see them.
    $transaction: vi.fn(async (work: (tx: unknown) => Promise<unknown>) =>
      work({ organizationMember: mockOrganizationMember }),
    ),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

function makeRequest(body: unknown) {
  return new NextRequest(
    "http://localhost/api/organization/members/mem_1/role",
    {
      method: "PUT",
      body: JSON.stringify(body),
    },
  );
}

describe("PUT /api/organization/members/:memberId/role", () => {
  it("returns 403 when caller is not ORG_ADMIN", async () => {
    const { PUT } = await import(
      "@/app/api/organization/members/[memberId]/role/route"
    );
    mockRequireOrgAdmin.mockRejectedValueOnce(new OrgAdminRequiredError());

    const response = await PUT(makeRequest({ role: "TEACHER" }), {
      params: Promise.resolve({ memberId: "mem_1" }),
    });
    expect(response.status).toBe(403);
    expect(mockOrganizationMember.update).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid role", async () => {
    const { PUT } = await import(
      "@/app/api/organization/members/[memberId]/role/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });

    const response = await PUT(makeRequest({ role: "SUPER_ADMIN" }), {
      params: Promise.resolve({ memberId: "mem_1" }),
    });
    expect(response.status).toBe(400);
  });

  it("returns 404 when member is not in caller's org", async () => {
    const { PUT } = await import(
      "@/app/api/organization/members/[memberId]/role/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockOrganizationMember.findFirst.mockResolvedValueOnce(null);

    const response = await PUT(makeRequest({ role: "TEACHER" }), {
      params: Promise.resolve({ memberId: "mem_other_org" }),
    });
    expect(response.status).toBe(404);
    expect(mockOrganizationMember.update).not.toHaveBeenCalled();
  });

  it("promotes a TEACHER to ORG_ADMIN successfully", async () => {
    const { PUT } = await import(
      "@/app/api/organization/members/[memberId]/role/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockOrganizationMember.findFirst.mockResolvedValueOnce({
      id: "mem_1",
      role: "TEACHER",
    });
    mockOrganizationMember.update.mockResolvedValueOnce({
      id: "mem_1",
      role: "ORG_ADMIN",
      userId: "u_t1",
      organizationId: "org_A",
    });

    const response = await PUT(makeRequest({ role: "ORG_ADMIN" }), {
      params: Promise.resolve({ memberId: "mem_1" }),
    });
    expect(response.status).toBe(200);
    expect(mockOrganizationMember.update).toHaveBeenCalledWith({
      where: { id: "mem_1" },
      data: { role: "ORG_ADMIN" },
      select: expect.any(Object),
    });
  });

  it("allows ORG_ADMIN to demote themselves while another ORG_ADMIN exists", async () => {
    const { PUT } = await import(
      "@/app/api/organization/members/[memberId]/role/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockOrganizationMember.findFirst.mockResolvedValueOnce({
      id: "mem_self",
      role: "ORG_ADMIN",
    });
    // One other ACTIVE ORG_ADMIN exists.
    mockOrganizationMember.count.mockResolvedValueOnce(1);
    mockOrganizationMember.update.mockResolvedValueOnce({
      id: "mem_self",
      role: "TEACHER",
      userId: "u_admin",
      organizationId: "org_A",
    });

    const response = await PUT(makeRequest({ role: "TEACHER" }), {
      params: Promise.resolve({ memberId: "mem_self" }),
    });
    expect(response.status).toBe(200);
  });

  it("returns 400 when demoting the sole remaining ORG_ADMIN", async () => {
    const { PUT } = await import(
      "@/app/api/organization/members/[memberId]/role/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockOrganizationMember.findFirst.mockResolvedValueOnce({
      id: "mem_self",
      role: "ORG_ADMIN",
    });
    // Excluding the candidate, no other ACTIVE ORG_ADMINs remain.
    mockOrganizationMember.count.mockResolvedValueOnce(0);

    const response = await PUT(makeRequest({ role: "TEACHER" }), {
      params: Promise.resolve({ memberId: "mem_self" }),
    });
    expect(response.status).toBe(400);
    expect(mockOrganizationMember.update).not.toHaveBeenCalled();
    const body = await response.json();
    expect(body.error).toMatch(/at least one ORG_ADMIN/);
  });

  it("treats a no-op transition (same role) as idempotent 200", async () => {
    const { PUT } = await import(
      "@/app/api/organization/members/[memberId]/role/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockOrganizationMember.findFirst.mockResolvedValueOnce({
      id: "mem_1",
      role: "TEACHER",
    });
    mockOrganizationMember.findUnique.mockResolvedValueOnce({
      id: "mem_1",
      role: "TEACHER",
      userId: "u_t1",
      organizationId: "org_A",
    });

    const response = await PUT(makeRequest({ role: "TEACHER" }), {
      params: Promise.resolve({ memberId: "mem_1" }),
    });
    expect(response.status).toBe(200);
    // No update + no last-admin count check on no-op.
    expect(mockOrganizationMember.update).not.toHaveBeenCalled();
    expect(mockOrganizationMember.count).not.toHaveBeenCalled();
  });
});
