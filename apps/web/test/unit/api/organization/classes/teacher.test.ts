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

const mockClass = {
  findFirst: vi.fn(),
  update: vi.fn(),
};
const mockOrganizationMember = {
  findFirst: vi.fn(),
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    class: mockClass,
    organizationMember: mockOrganizationMember,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

function makeRequest(body: unknown) {
  return new NextRequest(
    "http://localhost/api/organization/classes/cls_1/teacher",
    {
      method: "PUT",
      body: JSON.stringify(body),
    },
  );
}

describe("PUT /api/organization/classes/:classId/teacher", () => {
  it("returns 403 when caller is not ORG_ADMIN", async () => {
    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    mockRequireOrgAdmin.mockRejectedValueOnce(new OrgAdminRequiredError());

    const response = await PUT(makeRequest({ teacherId: "u_t1" }), {
      params: Promise.resolve({ classId: "cls_1" }),
    });
    expect(response.status).toBe(403);
    expect(mockClass.update).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid payload (no teacherId)", async () => {
    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });

    const response = await PUT(makeRequest({}), {
      params: Promise.resolve({ classId: "cls_1" }),
    });
    expect(response.status).toBe(400);
    expect(mockClass.update).not.toHaveBeenCalled();
  });

  it("returns 404 when class does not exist in caller's org", async () => {
    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockClass.findFirst.mockResolvedValueOnce(null);

    const response = await PUT(makeRequest({ teacherId: "u_t1" }), {
      params: Promise.resolve({ classId: "cls_missing" }),
    });
    expect(response.status).toBe(404);
    expect(mockClass.update).not.toHaveBeenCalled();
  });

  it("returns 200 when ORG_ADMIN assigns a same-org TEACHER to a same-org class", async () => {
    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockClass.findFirst.mockResolvedValueOnce({ id: "cls_1" });
    mockOrganizationMember.findFirst.mockResolvedValueOnce({ role: "TEACHER" });
    mockClass.update.mockResolvedValueOnce({
      id: "cls_1",
      name: "Algebra I",
      teacherId: "u_t1",
      organizationId: "org_A",
      updatedAt: new Date("2026-01-01"),
    });

    const response = await PUT(makeRequest({ teacherId: "u_t1" }), {
      params: Promise.resolve({ classId: "cls_1" }),
    });
    expect(response.status).toBe(200);
    expect(mockClass.update).toHaveBeenCalledWith({
      where: { id: "cls_1" },
      data: { teacherId: "u_t1" },
      select: expect.any(Object),
    });
  });

  it("allows ORG_ADMIN to also be assigned as teacher", async () => {
    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockClass.findFirst.mockResolvedValueOnce({ id: "cls_1" });
    mockOrganizationMember.findFirst.mockResolvedValueOnce({
      role: "ORG_ADMIN",
    });
    mockClass.update.mockResolvedValueOnce({
      id: "cls_1",
      name: "Algebra I",
      teacherId: "u_admin2",
      organizationId: "org_A",
      updatedAt: new Date("2026-01-01"),
    });

    const response = await PUT(makeRequest({ teacherId: "u_admin2" }), {
      params: Promise.resolve({ classId: "cls_1" }),
    });
    expect(response.status).toBe(200);
  });

  it("returns 400 when candidate teacher has STUDENT role", async () => {
    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockClass.findFirst.mockResolvedValueOnce({ id: "cls_1" });
    mockOrganizationMember.findFirst.mockResolvedValueOnce({ role: "STUDENT" });

    const response = await PUT(makeRequest({ teacherId: "u_s1" }), {
      params: Promise.resolve({ classId: "cls_1" }),
    });
    expect(response.status).toBe(400);
    expect(mockClass.update).not.toHaveBeenCalled();
  });

  it("returns 400 when teacherId is not an active member of caller's org and no other org membership exists", async () => {
    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockClass.findFirst.mockResolvedValueOnce({ id: "cls_1" });
    // Same-org membership lookup returns null AND cross-org lookup also null.
    mockOrganizationMember.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const response = await PUT(makeRequest({ teacherId: "u_unknown" }), {
      params: Promise.resolve({ classId: "cls_1" }),
    });
    expect(response.status).toBe(400);
    expect(mockClass.update).not.toHaveBeenCalled();
  });

  it("returns 403 when teacherId belongs to ANOTHER org (cross-org reassignment)", async () => {
    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockClass.findFirst.mockResolvedValueOnce({ id: "cls_1" });
    // Same-org lookup returns null, but the user IS active in some other org.
    mockOrganizationMember.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "mem_other" });

    const response = await PUT(makeRequest({ teacherId: "u_t_other" }), {
      params: Promise.resolve({ classId: "cls_1" }),
    });
    expect(response.status).toBe(403);
    expect(mockClass.update).not.toHaveBeenCalled();
  });
});
