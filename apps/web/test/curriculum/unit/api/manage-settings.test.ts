import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/utils/auth", () => ({ getUser: vi.fn() }));
vi.mock("@/lib/curriculum/manage-membership", () => ({
  requireActiveCurriculumManageMembership: vi.fn(),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    organization: { findUnique: vi.fn(), update: vi.fn() },
    organizationMember: { count: vi.fn() },
    adminAuditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  return { prisma };
});
vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import { GET, PATCH } from "@/app/api/curriculum/manage/settings/route";
import { getUser } from "@/utils/auth";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { prisma } from "@/lib/prisma";

const mockGetUser = getUser as ReturnType<typeof vi.fn>;
const mockAccess = requireActiveCurriculumManageMembership as ReturnType<typeof vi.fn>;
const mockPrisma = prisma as unknown as {
  organization: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  organizationMember: { count: ReturnType<typeof vi.fn> };
  adminAuditLog: { create: ReturnType<typeof vi.fn> };
  $transaction: ReturnType<typeof vi.fn>;
};

const ORG_ID = "org-1";
const ACTOR_ID = "user-admin";

describe("GET /api/curriculum/manage/settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ userId: ACTOR_ID });
    mockAccess.mockResolvedValue({
      membership: { id: "mem-1", organizationId: ORG_ID, userId: ACTOR_ID, role: "ORG_ADMIN", status: "ACTIVE", suspended: false },
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });
    const res = await GET(new Request("http://localhost/api/curriculum/manage/settings"));
    expect(res.status).toBe(401);
  });

  it("returns 403 for TEACHER role", async () => {
    mockAccess.mockResolvedValue({
      membership: { id: "mem-1", organizationId: ORG_ID, userId: ACTOR_ID, role: "TEACHER", status: "ACTIVE", suspended: false },
    });
    const res = await GET(new Request("http://localhost/api/curriculum/manage/settings"));
    expect(res.status).toBe(403);
  });

  it("returns org settings for ORG_ADMIN", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: ORG_ID,
      name: "Test Org",
      slug: "test-org",
      billingModel: "INDIVIDUAL",
      tokenStartDate: new Date("2026-01-01"),
      tokenEndDate: new Date("2026-12-31"),
      tokensMonthly: 1000,
      timezone: "UTC",
      createdAt: new Date("2025-06-01"),
    });
    mockPrisma.organizationMember.count
      .mockResolvedValueOnce(10)  // ACTIVE count
      .mockResolvedValueOnce(3);  // INVITED count

    const res = await GET(new Request("http://localhost/api/curriculum/manage/settings"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.name).toBe("Test Org");
    expect(body.data.memberCount).toBe(10);
    expect(body.data.pendingInviteCount).toBe(3);
  });
});

describe("PATCH /api/curriculum/manage/settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ userId: ACTOR_ID });
    mockAccess.mockResolvedValue({
      membership: { id: "mem-1", organizationId: ORG_ID, userId: ACTOR_ID, role: "ORG_ADMIN", status: "ACTIVE", suspended: false },
    });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: typeof mockPrisma) => unknown) => fn(mockPrisma));
  });
  afterEach(() => vi.restoreAllMocks());

  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });
    const req = new Request("http://localhost/api/curriculum/manage/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "New Name" }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(401);
  });

  it("returns 403 for TEACHER role", async () => {
    mockAccess.mockResolvedValue({
      membership: { id: "mem-1", organizationId: "org-1", userId: "user-admin", role: "TEACHER", status: "ACTIVE", suspended: false },
    });
    const req = new Request("http://localhost/api/curriculum/manage/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "New Name" }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(403);
  });

  it("returns 400 for invalid name (too short)", async () => {
    const req = new Request("http://localhost/api/curriculum/manage/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "A" }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(400);
  });

  it("updates org name and creates audit log", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({ id: ORG_ID, name: "Old Name" });
    mockPrisma.organization.update.mockResolvedValue({ id: ORG_ID, name: "New Name" });
    mockPrisma.adminAuditLog.create.mockResolvedValue({ id: "audit-1" });

    const req = new Request("http://localhost/api/curriculum/manage/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "New Name" }),
    });
    const res = await PATCH(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.name).toBe("New Name");
    const auditMod = await import("@/lib/audit/log");
    const emitAuditEvent = auditMod.emitAuditEvent as ReturnType<typeof vi.fn>;
    expect(emitAuditEvent).toHaveBeenCalled();
  });
});
