import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockGetUser = vi.fn();
vi.mock("@/utils/auth", () => ({
  getUser: () => mockGetUser(),
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: vi.fn().mockResolvedValue({ allowed: true }),
  }),
  getClientIp: () => "127.0.0.1",
  getRateLimitKey: () => "user:test-user",
}));

vi.mock("@/lib/auth/audit-log", () => ({
  logSsoAuditEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

const mockTransaction = vi.fn();
const mockPrisma = {
  user: { findUnique: vi.fn(), update: vi.fn() },
  organization: { findUnique: vi.fn() },
  organizationMember: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  classEnrollment: { updateMany: vi.fn() },
  ssoIdentity: { deleteMany: vi.fn() },
  ssoConfig: { findMany: vi.fn() },
  $transaction: (fn: (tx: unknown) => unknown) => mockTransaction(fn),
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

beforeEach(() => {
  vi.clearAllMocks();
  // Default: execute the callback with mockPrisma
  mockTransaction.mockImplementation((fn) => fn(mockPrisma));
  // Default: no SSO configs for the org
  mockPrisma.ssoConfig.findMany.mockResolvedValue([]);
  // Default: no other org memberships
  mockPrisma.organizationMember.findMany.mockResolvedValue([]);
});

describe("POST /api/user/migrate", () => {
  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });

    const { POST } = await import("@/app/api/user/migrate/route");
    const request = new NextRequest("http://localhost/api/user/migrate", {
      method: "POST",
      body: JSON.stringify({ personalEmail: "me@personal.com", confirm: true }),
    });
    const response = await POST(request);

    expect(response.status).toBe(401);
  });

  it("returns 400 when personalEmail is missing", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });

    const { POST } = await import("@/app/api/user/migrate/route");
    const request = new NextRequest("http://localhost/api/user/migrate", {
      method: "POST",
      body: JSON.stringify({}),
    });
    const response = await POST(request);

    expect(response.status).toBe(400);
  });

  it("returns 400 when personalEmail is invalid", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });

    const { POST } = await import("@/app/api/user/migrate/route");
    const request = new NextRequest("http://localhost/api/user/migrate", {
      method: "POST",
      body: JSON.stringify({ personalEmail: "not-an-email" }),
    });
    const response = await POST(request);

    expect(response.status).toBe(400);
  });

  it("returns 400 when confirm is missing", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });

    const { POST } = await import("@/app/api/user/migrate/route");
    const request = new NextRequest("http://localhost/api/user/migrate", {
      method: "POST",
      body: JSON.stringify({ personalEmail: "me@personal.com" }),
    });
    const response = await POST(request);

    expect(response.status).toBe(400);
  });

  it("returns 400 when user has no active organization", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      email: "user@school.edu",
      activeOrganizationId: null,
    });

    const { POST } = await import("@/app/api/user/migrate/route");
    const request = new NextRequest("http://localhost/api/user/migrate", {
      method: "POST",
      body: JSON.stringify({ personalEmail: "me@personal.com", confirm: true }),
    });
    const response = await POST(request);

    expect(response.status).toBe(400);
  });

  it("returns 409 when personalEmail is already taken", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: "user_1",
        email: "user@school.edu",
        activeOrganizationId: "org_1",
      })
      .mockResolvedValueOnce({ id: "user_other" }); // email collision

    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org_1",
      name: "Test School",
    });

    const { POST } = await import("@/app/api/user/migrate/route");
    const request = new NextRequest("http://localhost/api/user/migrate", {
      method: "POST",
      body: JSON.stringify({ personalEmail: "taken@personal.com", confirm: true }),
    });
    const response = await POST(request);

    expect(response.status).toBe(409);
  });

  it("successfully migrates user out of organization", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: "user_1",
        email: "user@school.edu",
        activeOrganizationId: "org_1",
      })
      .mockResolvedValueOnce(null); // email not taken

    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org_1",
      name: "Test School",
    });
    mockPrisma.organizationMember.findUnique.mockResolvedValue({
      id: "mem_1",
      organizationId: "org_1",
      userId: "user_1",
      status: "ACTIVE",
    });
    mockPrisma.organizationMember.update.mockResolvedValue({ id: "mem_1" });
    mockPrisma.classEnrollment.updateMany.mockResolvedValue({ count: 2 });
    mockPrisma.ssoIdentity.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.user.update.mockResolvedValue({ id: "user_1" });

    const { POST } = await import("@/app/api/user/migrate/route");
    const request = new NextRequest("http://localhost/api/user/migrate", {
      method: "POST",
      body: JSON.stringify({ personalEmail: "me@personal.com", confirm: true }),
    });
    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.migrated).toBe(true);
  });

  it("allows migration when personalEmail matches current email", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "user_1",
      email: "user@personal.com",
      activeOrganizationId: "org_1",
    });

    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org_1",
      name: "Test School",
    });
    mockPrisma.organizationMember.findUnique.mockResolvedValue({
      id: "mem_1",
      organizationId: "org_1",
      userId: "user_1",
      status: "ACTIVE",
    });
    mockPrisma.organizationMember.update.mockResolvedValue({ id: "mem_1" });
    mockPrisma.classEnrollment.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.ssoIdentity.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.user.update.mockResolvedValue({ id: "user_1" });

    const { POST } = await import("@/app/api/user/migrate/route");
    const request = new NextRequest("http://localhost/api/user/migrate", {
      method: "POST",
      body: JSON.stringify({ personalEmail: "user@personal.com", confirm: true }),
    });
    const response = await POST(request);

    expect(response.status).toBe(200);
  });
});
