import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => {
  const { createMockPrisma } = require("@thorneai/test-utils");
  return { mockPrisma: createMockPrisma() };
});

vi.mock("@thorneai/db", () => ({
  prisma: mockPrisma,
}));

import { buildJwtPayload } from "../../../src/lib/jwt-claims";

const baseUser = {
  id: "user_1",
  email: "u@example.com",
  name: "User One",
  activeOrganizationId: null as string | null,
  role: "user",
  adminRole: null as string | null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.organizationMember.findUnique.mockResolvedValue(null);
});

describe("buildJwtPayload", () => {
  it("returns isIDD=false when there is no active org", async () => {
    const payload = await buildJwtPayload({ ...baseUser });
    expect(payload).toMatchObject({
      sub: "user_1",
      organizationId: null,
      organizationRole: null,
      isIDD: false,
    });
    expect(mockPrisma.organizationMember.findUnique).not.toHaveBeenCalled();
  });

  it("emits isIDD=true for an ACTIVE STUDENT membership flagged as IDD", async () => {
    mockPrisma.organizationMember.findUnique.mockResolvedValue({
      role: "STUDENT",
      status: "ACTIVE",
      isIDD: true,
    });
    const payload = await buildJwtPayload(
      { ...baseUser, activeOrganizationId: "org_1" },
      "org_1",
    );
    expect(payload).toMatchObject({
      organizationId: "org_1",
      organizationRole: "STUDENT",
      isIDD: true,
    });
  });

  it("forces isIDD=false for a TEACHER even if the column is somehow true", async () => {
    // Should never happen given the IDD update endpoint guard, but the JWT
    // layer must defend against a malformed row leaking the flag onto a
    // non-student token (it would otherwise unlock the IDD view for a
    // teacher/org admin).
    mockPrisma.organizationMember.findUnique.mockResolvedValue({
      role: "TEACHER",
      status: "ACTIVE",
      isIDD: true,
    });
    const payload = await buildJwtPayload(
      { ...baseUser, activeOrganizationId: "org_1" },
      "org_1",
    );
    expect(payload.organizationRole).toBe("TEACHER");
    expect(payload.isIDD).toBe(false);
  });

  it("does not surface org or IDD when the membership is not ACTIVE", async () => {
    mockPrisma.organizationMember.findUnique.mockResolvedValue({
      role: "STUDENT",
      status: "INVITED",
      isIDD: true,
    });
    const payload = await buildJwtPayload(
      { ...baseUser, activeOrganizationId: "org_1" },
      "org_1",
    );
    expect(payload.organizationId).toBeNull();
    expect(payload.organizationRole).toBeNull();
    expect(payload.isIDD).toBe(false);
  });

  it("prefers session activeOrganizationId over the user column", async () => {
    mockPrisma.organizationMember.findUnique.mockResolvedValue({
      role: "STUDENT",
      status: "ACTIVE",
      isIDD: false,
    });
    await buildJwtPayload(
      { ...baseUser, activeOrganizationId: "org_user" },
      "org_session",
    );
    const arg = mockPrisma.organizationMember.findUnique.mock.calls[0]?.[0];
    expect(arg.where.organizationId_userId.organizationId).toBe("org_session");
  });
});
