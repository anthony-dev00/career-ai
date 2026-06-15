/**
 * Phase 9.1 — Portal isolation between admin and org-admin audit feeds.
 *
 * The two-table strict split (Phase 2) keeps Thorne staff actions
 * (`AdminAuditLog`) physically separate from org-internal events
 * (`OrganizationAuditLog`). The `/api/admin/audit-logs` endpoint reads
 * only `AdminAuditLog`; the `/api/organization/audit` endpoint reads only
 * `OrganizationAuditLog`. Cross-cutting events (e.g. tenant edits done by
 * Thorne staff) are written via dual-emit with a shared `correlationId`.
 *
 * This file locks down those isolation guarantees end-to-end through
 * the route handlers (not directly against Prisma) so a refactor that
 * accidentally points either endpoint at the wrong table is caught.
 *
 * Sub-tests:
 *   1. Org-internal MEMBER_INVITED → present in /api/organization/audit,
 *      absent from /api/admin/audit-logs
 *   2. Admin-only ADMIN_INVITE_CREATED → present in /api/admin/audit-logs,
 *      absent from /api/organization/audit
 *   3. Cross-cutting TENANT_UPDATED dual-emit → both portals see their
 *      respective row and the correlationId matches across tables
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

import { GET as adminAuditGET } from "@/app/api/admin/audit-logs/route";
import { GET as orgAuditGET } from "@/app/api/organization/audit/route";
import { emitAuditEvent, emitAdminAuditEvent } from "@/lib/audit/log";
import { getSessionFromCookies } from "@/lib/auth";

import {
  fakeSession,
  resetTestDb,
  seedOrganization,
  seedUserWithPassword,
} from "./workflows/_helpers/seed";

const mockGetSession = vi.mocked(getSessionFromCookies);

interface AdminAuditEntry {
  id: string;
  action: string;
  organizationId: string | null;
  correlationId: string | null;
  adminId: string;
}

interface OrgAuditEntry {
  id: string;
  event: string;
  correlationId: string | null;
  actorName: string | null;
}

interface AdminAuditResponse {
  data: AdminAuditEntry[];
  meta: { total: number };
}

interface OrgAuditResponse {
  entries: OrgAuditEntry[];
  pagination: { total: number };
}

function authAsThorneOwner(opts: { userId: string; email: string }): void {
  mockGetSession.mockResolvedValue(
    fakeSession({
      userId: opts.userId,
      email: opts.email,
      isAdmin: true,
      adminRole: AdminRole.OWNER,
    }) as never,
  );
}

function authAsOrgAdmin(opts: {
  userId: string;
  email: string;
  organizationId: string;
}): void {
  mockGetSession.mockResolvedValue(
    fakeSession({
      userId: opts.userId,
      email: opts.email,
      organizationId: opts.organizationId,
      organizationRole: "ORG_ADMIN",
    }) as never,
  );
}

async function fetchAdminFeed(): Promise<AdminAuditResponse> {
  const res = await adminAuditGET(
    new Request("http://localhost/api/admin/audit-logs"),
  );
  expect(res.status).toBe(200);
  return (await res.json()) as AdminAuditResponse;
}

async function fetchOrgFeed(): Promise<OrgAuditResponse> {
  const res = await orgAuditGET(
    new Request("http://localhost/api/organization/audit"),
  );
  expect(res.status).toBe(200);
  return (await res.json()) as OrgAuditResponse;
}

describe("audit portal isolation (integration)", () => {
  beforeEach(async () => {
    await resetTestDb();
    vi.clearAllMocks();
  });

  it("MEMBER_INVITED writes only to org feed; admin feed never sees it", async () => {
    const seeded = await seedOrganization({ slug: "portal-isolate-1" });
    const owner = await seedUserWithPassword({
      email: "owner-isolate-1@thorne.test",
      role: "admin",
      adminRole: AdminRole.OWNER,
    });

    // Org-internal write: invite a brand-new user.
    await emitAuditEvent({
      event: "MEMBER_INVITED",
      organizationId: seeded.organization.id,
      actorId: seeded.orgAdmin.user.id,
    });

    // ORG_ADMIN sees it on /api/organization/audit
    authAsOrgAdmin({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });
    const orgFeed = await fetchOrgFeed();
    expect(orgFeed.entries.some((e) => e.event === "MEMBER_INVITED")).toBe(
      true,
    );

    // Thorne OWNER does NOT see it on /api/admin/audit-logs
    authAsThorneOwner({ userId: owner.user.id, email: owner.user.email });
    const adminFeed = await fetchAdminFeed();
    expect(
      adminFeed.data.some((e) => e.action === "MEMBER_INVITED"),
      "MEMBER_INVITED leaked into AdminAuditLog",
    ).toBe(false);
  });

  it("ADMIN_INVITE_CREATED writes only to admin feed; org feed never sees it", async () => {
    const seeded = await seedOrganization({ slug: "portal-isolate-2" });
    const owner = await seedUserWithPassword({
      email: "owner-isolate-2@thorne.test",
      role: "admin",
      adminRole: AdminRole.OWNER,
    });

    // Admin-only write: invite a new Thorne admin.
    await emitAdminAuditEvent({
      event: "ADMIN_INVITE_CREATED",
      organizationId: null,
      actorId: owner.user.id,
      metadata: { invitedEmail: "future-admin@thorne.test" },
    });

    // Thorne OWNER sees it on /api/admin/audit-logs
    authAsThorneOwner({ userId: owner.user.id, email: owner.user.email });
    const adminFeed = await fetchAdminFeed();
    expect(
      adminFeed.data.some((e) => e.action === "ADMIN_INVITE_CREATED"),
    ).toBe(true);

    // ORG_ADMIN does NOT see it on /api/organization/audit
    authAsOrgAdmin({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });
    const orgFeed = await fetchOrgFeed();
    expect(
      orgFeed.entries.some((e) => e.event === "ADMIN_INVITE_CREATED"),
      "ADMIN_INVITE_CREATED leaked into OrganizationAuditLog",
    ).toBe(false);
  });

  it("TENANT_UPDATED cross-post writes both rows under one correlationId", async () => {
    const seeded = await seedOrganization({ slug: "portal-isolate-3" });
    const owner = await seedUserWithPassword({
      email: "owner-isolate-3@thorne.test",
      role: "admin",
      adminRole: AdminRole.OWNER,
    });

    // Mirror the production /api/admin/organizations/[id] dual-emit pattern:
    // platform staff edited the tenant, write the platform-side row first
    // and pass its correlationId into the org-side cross-post.
    const { correlationId } = await emitAdminAuditEvent({
      event: "TENANT_UPDATED",
      organizationId: seeded.organization.id,
      actorId: owner.user.id,
      metadata: { diff: { name: "Renamed by Support" } },
    });
    await emitAuditEvent({
      event: "TENANT_UPDATED_BY_PLATFORM",
      organizationId: seeded.organization.id,
      actorId: owner.user.id,
      correlationId,
      metadata: { diff: { name: "Renamed by Support" } },
    });

    // Thorne admin sees TENANT_UPDATED with the shared correlationId
    authAsThorneOwner({ userId: owner.user.id, email: owner.user.email });
    const adminFeed = await fetchAdminFeed();
    const adminRow = adminFeed.data.find((e) => e.action === "TENANT_UPDATED");
    expect(adminRow).toBeTruthy();
    expect(adminRow?.correlationId).toBe(correlationId);
    expect(adminRow?.organizationId).toBe(seeded.organization.id);

    // ORG_ADMIN sees TENANT_UPDATED_BY_PLATFORM (NOT TENANT_UPDATED) with
    // the same correlationId — this is the cross-post linkage forensic
    // queries rely on.
    authAsOrgAdmin({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });
    const orgFeed = await fetchOrgFeed();
    const orgRow = orgFeed.entries.find(
      (e) => e.event === "TENANT_UPDATED_BY_PLATFORM",
    );
    expect(orgRow).toBeTruthy();
    expect(orgRow?.correlationId).toBe(correlationId);

    // Belt-and-suspenders: the platform-tier event MUST NOT appear in the
    // org feed (the org sees the cross-post variant instead).
    expect(
      orgFeed.entries.some((e) => e.event === "TENANT_UPDATED"),
      "platform-tier TENANT_UPDATED leaked into OrganizationAuditLog",
    ).toBe(false);
  });
});
