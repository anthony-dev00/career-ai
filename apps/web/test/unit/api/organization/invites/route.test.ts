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

const mockUserInvite = {
  findFirst: vi.fn(),
  create: vi.fn(),
};
const mockOrganizationMember = {
  findFirst: vi.fn(),
  upsert: vi.fn(),
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    userInvite: mockUserInvite,
    organizationMember: mockOrganizationMember,
    $transaction: vi.fn(async (work: (tx: unknown) => Promise<unknown>) =>
      work({
        userInvite: mockUserInvite,
        organizationMember: mockOrganizationMember,
      }),
    ),
  },
}));

const mockSendEmail = vi.fn();
vi.mock("@/lib/resend", () => ({
  sendUserInviteEmail: mockSendEmail,
}));

vi.mock("@/lib/crypto", () => ({
  generateInviteToken: () => "TEST_TOKEN_DETERMINISTIC",
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.com");
});

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/organization/invites", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/organization/invites", () => {
  it("returns 403 when caller is not ORG_ADMIN", async () => {
    const { POST } = await import("@/app/api/organization/invites/route");
    mockRequireOrgAdmin.mockRejectedValueOnce(new OrgAdminRequiredError());

    const response = await POST(
      makeRequest({ email: "x@example.com", role: "STUDENT" }),
    );
    expect(response.status).toBe(403);
    expect(mockUserInvite.create).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 400 for missing role", async () => {
    const { POST } = await import("@/app/api/organization/invites/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });

    const response = await POST(makeRequest({ email: "x@example.com" }));
    expect(response.status).toBe(400);
    expect(mockUserInvite.create).not.toHaveBeenCalled();
  });

  it("creates an invite scoped to the SESSION org and returns redeemUrl", async () => {
    const { POST } = await import("@/app/api/organization/invites/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockUserInvite.findFirst.mockResolvedValueOnce(null);
    mockOrganizationMember.findFirst.mockResolvedValueOnce(null);
    const expiresAt = new Date("2026-05-17T00:00:00Z");
    mockUserInvite.create.mockResolvedValueOnce({
      id: "inv_1",
      token: "TEST_TOKEN_DETERMINISTIC",
      expiresAt,
      email: "x@example.com",
    });

    const response = await POST(
      makeRequest({
        // body organizationId would be ignored — there's no field for it,
        // but the schema is strict so any rogue value is dropped anyway.
        email: "X@Example.com",
        role: "TEACHER",
        name: "Xavier",
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.inviteId).toBe("inv_1");
    expect(body.token).toBe("TEST_TOKEN_DETERMINISTIC");
    expect(body.redeemUrl).toBe(
      "https://app.example.com/auth/invite/TEST_TOKEN_DETERMINISTIC",
    );

    // Force-scope to session org.
    expect(mockUserInvite.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: "org_A",
          email: "x@example.com",
          createdByUserId: "u_admin",
        }),
      }),
    );

    // OrganizationMember keeps role current (TEACHER, INVITED).
    expect(mockOrganizationMember.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          organizationId: "org_A",
          invitedEmail: "x@example.com",
          role: "TEACHER",
        }),
      }),
    );

    // Critical guarantee: the email service is NEVER called from this route.
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 409 when an active invite already exists for the same email", async () => {
    const { POST } = await import("@/app/api/organization/invites/route");
    mockRequireOrgAdmin.mockResolvedValueOnce({
      userId: "u_admin",
      organizationId: "org_A",
    });
    mockUserInvite.findFirst.mockResolvedValueOnce({
      id: "inv_existing",
      token: "EXISTING_TOKEN",
      expiresAt: new Date("2026-05-17T00:00:00Z"),
    });

    const response = await POST(
      makeRequest({ email: "dup@example.com", role: "STUDENT" }),
    );

    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.inviteId).toBe("inv_existing");
    expect(body.redeemUrl).toBe(
      "https://app.example.com/auth/invite/EXISTING_TOKEN",
    );
    expect(mockUserInvite.create).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });
});
