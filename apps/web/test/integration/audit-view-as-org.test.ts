/**
 * Integration tests for `GET /api/admin/organizations/[id]/audit`.
 *
 * Verifies:
 *   1. An OWNER admin can pull a tenant org's INTERNAL audit feed; the
 *      access self-audits in two places under one correlationId
 *      (AdminAuditLog.ORG_AUDIT_VIEWED + OrganizationAuditLog
 *      .ORG_AUDIT_VIEWED_BY_PLATFORM).
 *   2. A non-OWNER admin (e.g. SUPPORT) is rejected with 403.
 *
 * The session cookie pipeline is mocked at `getSessionFromCookies`; below
 * that, `requireAdminPermission` re-reads the User row from Postgres so
 * the seeded `role: "admin"` + `adminRole` row is what actually grants
 * (or denies) access.
 */
import { AdminRole } from "@thorneai/db";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>(
    "@/lib/auth",
  );
  return {
    ...actual,
    clearAuthCookies: vi.fn(async () => undefined),
    getSessionFromCookies: vi.fn(),
  };
});

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { GET } from "@/app/api/admin/organizations/[id]/audit/route";
import { emitAuditEvent } from "@/lib/audit/log";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import {
  fakeSession,
  resetTestDb,
  seedOrganization,
  seedUserWithPassword,
} from "./workflows/_helpers/seed";

const mockGetSession = vi.mocked(getSessionFromCookies);

function authAsAdmin(opts: {
  userId: string;
  email: string;
  adminRole: AdminRole;
}): void {
  const session = fakeSession({
    userId: opts.userId,
    email: opts.email,
    isAdmin: true,
    adminRole: opts.adminRole,
  });
  mockGetSession.mockResolvedValue(session as never);
}

async function seedThorneAdmin(role: AdminRole) {
  return seedUserWithPassword({
    email: `${role.toLowerCase()}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 6)}@workflow.test.example`,
    name: `Thorne ${role}`,
    role: "admin",
    adminRole: role,
    emailVerified: true,
  });
}

function makeRequest(orgId: string, search = ""): Request {
  return new Request(
    `http://localhost/api/admin/organizations/${orgId}/audit${search}`,
  );
}

describe("GET /api/admin/organizations/[id]/audit", () => {
  beforeEach(async () => {
    await resetTestDb();
    vi.clearAllMocks();
  });

  it("OWNER can view org's audit log; access self-audits + cross-posts under one correlationId", async () => {
    const owner = await seedThorneAdmin(AdminRole.OWNER);
    const seeded = await seedOrganization({ slug: "view-as-org-1" });
    // Pre-seed a real org-internal event so the response is non-empty.
    await emitAuditEvent({
      event: "MEMBER_INVITED",
      organizationId: seeded.organization.id,
      actorId: seeded.orgAdmin.user.id,
    });

    authAsAdmin({
      userId: owner.user.id,
      email: owner.user.email,
      adminRole: AdminRole.OWNER,
    });

    const res = await GET(makeRequest(seeded.organization.id), {
      params: Promise.resolve({ id: seeded.organization.id }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.entries.length).toBeGreaterThanOrEqual(1);
    expect(body.pagination).toMatchObject({ page: 1, limit: 50 });

    // Self-audit row in AdminAuditLog (Thorne staff trail)
    const adminRow = await prisma.adminAuditLog.findFirstOrThrow({
      where: { action: "ORG_AUDIT_VIEWED" },
    });
    expect(adminRow.adminId).toBe(owner.user.id);
    expect(adminRow.organizationId).toBe(seeded.organization.id);
    expect(adminRow.correlationId).toBeTruthy();
    expect(adminRow.actionLabel).toBe("Viewed org audit (support access)");

    // Cross-post in OrganizationAuditLog (org's own trail)
    const orgRow = await prisma.organizationAuditLog.findFirstOrThrow({
      where: {
        organizationId: seeded.organization.id,
        event: "ORG_AUDIT_VIEWED_BY_PLATFORM",
      },
    });
    expect(orgRow.actorId).toBe(owner.user.id);
    expect(orgRow.correlationId).toBe(adminRow.correlationId);
  });

  it("non-OWNER admin (SUPPORT) gets 403", async () => {
    const support = await seedThorneAdmin(AdminRole.SUPPORT);
    const seeded = await seedOrganization({ slug: "view-as-org-2" });

    authAsAdmin({
      userId: support.user.id,
      email: support.user.email,
      adminRole: AdminRole.SUPPORT,
    });

    const res = await GET(makeRequest(seeded.organization.id), {
      params: Promise.resolve({ id: seeded.organization.id }),
    });
    expect(res.status).toBe(403);

    // No self-audit row should be written when access is denied.
    const adminRowCount = await prisma.adminAuditLog.count({
      where: { action: "ORG_AUDIT_VIEWED" },
    });
    expect(adminRowCount).toBe(0);
    const orgRowCount = await prisma.organizationAuditLog.count({
      where: { event: "ORG_AUDIT_VIEWED_BY_PLATFORM" },
    });
    expect(orgRowCount).toBe(0);
  });

  it("non-OWNER admin (ADMIN) also gets 403 — only OWNER may view org-internal audits", async () => {
    const admin = await seedThorneAdmin(AdminRole.ADMIN);
    const seeded = await seedOrganization({ slug: "view-as-org-3" });

    authAsAdmin({
      userId: admin.user.id,
      email: admin.user.email,
      adminRole: AdminRole.ADMIN,
    });

    const res = await GET(makeRequest(seeded.organization.id), {
      params: Promise.resolve({ id: seeded.organization.id }),
    });
    expect(res.status).toBe(403);
  });
});
