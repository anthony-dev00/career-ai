/**
 * Workflow #12 — IDD invitation lifecycle end-to-end.
 *
 * Exercises every entry point that can set or change a student's IDD flag,
 * against the real test Postgres so we catch schema/Prisma drift the unit
 * mocks would silently paper over:
 *
 *   - POST /api/curriculum/manage/invite (single)        — isIDD persisted
 *     onto UserInvite + OrganizationMember (INVITED row).
 *   - POST /api/curriculum/manage/invite/bulk (paste)    — per-row isIDD
 *     persisted; isIDD ignored when role!=STUDENT.
 *   - POST /api/invites/bulk (multipart CSV upload)      — isIDD column
 *     parsed, persisted, and (for actor=ORG_ADMIN) flips the flag on an
 *     EXISTING active student plus revokes their sessions and emits a
 *     MEMBER_IDD_CHANGED audit row. For actor=TEACHER, the flip is
 *     skipped and no audit fires.
 *   - PATCH /api/curriculum/manage/members/:id/idd       — flips, revokes
 *     sessions, and the audit row carries `targetUserId` so the feed
 *     resolves the student's name/email instead of "(unknown user)".
 *
 * Together these guard the accommodations boundary: only ORG_ADMIN +
 * platform staff may mutate IDD on someone who is already a member.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  OrganizationMemberRole,
  OrganizationMemberStatus,
} from "@thorneai/db";

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    clearAuthCookies: vi.fn(async () => undefined),
    getSessionFromCookies: vi.fn(),
  };
});

vi.mock("@/utils/auth", () => ({ getUser: vi.fn() }));

vi.mock("@/lib/auth/server", () => ({
  // The bulk endpoint resolves its actor through getServerSession from
  // @/lib/auth/server (NOT @/lib/auth). Mock it independently so we can
  // simulate platform-admin / org-admin / teacher uploads without
  // colliding with the legacy getSessionFromCookies path used elsewhere.
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/admin/rbac", async () => {
  const actual = await vi.importActual<typeof import("@/lib/admin/rbac")>(
    "@/lib/admin/rbac",
  );
  return {
    ...actual,
    requireAdminPermission: vi.fn(),
  };
});

vi.mock("@/lib/resend", () => ({
  sendUserInviteEmail: vi.fn(async () => undefined),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyOrgAdminsMemberInvited: vi.fn(async () => undefined),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { getSessionFromCookies } from "@/lib/auth";
import { getUser } from "@/utils/auth";
import { getServerSession } from "@/lib/auth/server";
import { requireAdminPermission } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";

import {
  addOrgMember,
  fakeSession,
  resetWorkflowDB,
  seedOrganization,
} from "./_helpers/seed";

const mockGetSession = vi.mocked(getSessionFromCookies);
const mockGetUser = vi.mocked(getUser);
const mockGetServerSession = vi.mocked(getServerSession);
const mockRequireAdminPermission = vi.mocked(requireAdminPermission);

function authAs(opts: {
  userId: string;
  email: string;
  organizationId: string;
  organizationRole: "ORG_ADMIN" | "TEACHER" | "STUDENT";
  isAdmin?: boolean;
}) {
  const session = fakeSession({
    userId: opts.userId,
    email: opts.email,
    organizationId: opts.organizationId,
    organizationRole: opts.organizationRole,
  });
  // Both auth surfaces resolve to the same logical user. Server-session
  // shape (used by the multipart bulk route) carries `isAdmin`; the
  // legacy session from getSessionFromCookies doesn't.
  mockGetSession.mockResolvedValue(session as never);
  mockGetUser.mockResolvedValue({
    userId: opts.userId,
    email: opts.email,
    session: session as never,
  });
  mockGetServerSession.mockResolvedValue({
    user: {
      id: opts.userId,
      email: opts.email,
      organizationId: opts.organizationId,
      organizationRole: opts.organizationRole,
      isAdmin: opts.isAdmin ?? false,
    },
  } as never);
}

function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function multipartRequest(form: FormData): Request {
  return new Request("http://localhost:3000/api/invites/bulk", {
    method: "POST",
    body: form,
  });
}

function csvFile(rows: string[][], filename = "invites.csv"): File {
  const csv = rows.map((r) => r.join(",")).join("\r\n") + "\r\n";
  return new File([csv], filename, { type: "text/csv" });
}

describe("Workflow 12 — IDD invitation lifecycle", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
    vi.clearAllMocks();
  });

  // ─── Single invite ────────────────────────────────────────────────────

  it("single curriculum invite persists isIDD on UserInvite + OrganizationMember", async () => {
    const seeded = await seedOrganization({ slug: "idd-single" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "ORG_ADMIN",
    });

    const { POST } = await import("@/app/api/curriculum/manage/invite/route");
    const res = await POST(
      jsonRequest("http://localhost:3000/api/curriculum/manage/invite", "POST", {
        email: "single-idd@workflow.test.example",
        role: "STUDENT",
        isIDD: true,
      }),
    );
    expect(res.status).toBe(201);

    const invite = await prisma.userInvite.findFirst({
      where: { email: "single-idd@workflow.test.example" },
    });
    expect(invite?.isIDD).toBe(true);

    const member = await prisma.organizationMember.findFirst({
      where: {
        organizationId: seeded.organization.id,
        invitedEmail: "single-idd@workflow.test.example",
      },
    });
    expect(member).toMatchObject({
      role: OrganizationMemberRole.STUDENT,
      status: OrganizationMemberStatus.INVITED,
      isIDD: true,
    });
  });

  it("single invite forces isIDD=false on TEACHER even when body claims true", async () => {
    const seeded = await seedOrganization({ slug: "idd-single-teacher" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "ORG_ADMIN",
    });

    const { POST } = await import("@/app/api/curriculum/manage/invite/route");
    await POST(
      jsonRequest("http://localhost:3000/api/curriculum/manage/invite", "POST", {
        email: "teacher-not-idd@workflow.test.example",
        role: "TEACHER",
        isIDD: true,
      }),
    );

    const invite = await prisma.userInvite.findFirst({
      where: { email: "teacher-not-idd@workflow.test.example" },
    });
    expect(invite?.isIDD).toBe(false);
  });

  // ─── Paste-style bulk via /api/curriculum/manage/invite/bulk ──────────

  it("paste-bulk persists per-entry isIDD on STUDENT, drops it on TEACHER", async () => {
    const seeded = await seedOrganization({ slug: "idd-paste" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "ORG_ADMIN",
    });

    const { POST } = await import(
      "@/app/api/curriculum/manage/invite/bulk/route"
    );
    const res = await POST(
      jsonRequest(
        "http://localhost:3000/api/curriculum/manage/invite/bulk",
        "POST",
        {
          invites: [
            { email: "p1@workflow.test.example", role: "STUDENT", isIDD: true },
            { email: "p2@workflow.test.example", role: "STUDENT", isIDD: false },
            { email: "p3@workflow.test.example", role: "TEACHER", isIDD: true },
          ],
        },
      ),
    );
    expect(res.status).toBe(201);

    const invites = await prisma.userInvite.findMany({
      where: { organizationId: seeded.organization.id },
      orderBy: { email: "asc" },
    });
    expect(invites.map((i) => [i.email, i.isIDD])).toEqual([
      ["p1@workflow.test.example", true],
      ["p2@workflow.test.example", false],
      ["p3@workflow.test.example", false], // teacher → server-forced false
    ]);
  });

  // ─── Multipart bulk via /api/invites/bulk ─────────────────────────────

  it("CSV upload by ORG_ADMIN flips IDD on an existing student, revokes sessions, and audits MEMBER_IDD_CHANGED", async () => {
    const seeded = await seedOrganization({ slug: "idd-csv-orgadm" });

    // Pre-existing ACTIVE student with isIDD=false. The upload sets IDD=true.
    const student = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
      email: "existing-student@workflow.test.example",
    });
    // Seed a session for the student so we can verify it gets revoked.
    await prisma.session.create({
      data: {
        id: "sess_existing_student",
        userId: student.user.user.id,
        token: "tok-revoke-target",
        expiresAt: new Date(Date.now() + 86400_000),
        ipAddress: null,
        userAgent: null,
      },
    });

    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "ORG_ADMIN",
    });

    const form = new FormData();
    form.append(
      "file",
      csvFile([
        ["email", "IDD"],
        ["existing-student@workflow.test.example", "yes"],
      ]),
    );
    form.append("role", "STUDENT");

    const { POST } = await import("@/app/api/invites/bulk/route");
    const res = await POST(multipartRequest(form));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.summary.alreadyMember).toBe(1);
    expect(body.data.results[0].message).toMatch(/IDD flag updated/i);

    // Membership flipped.
    const refreshed = await prisma.organizationMember.findUnique({
      where: { id: student.member.id },
    });
    expect(refreshed?.isIDD).toBe(true);

    // Sessions for the affected user were revoked.
    const remainingSessions = await prisma.session.findMany({
      where: { userId: student.user.user.id },
    });
    expect(remainingSessions).toHaveLength(0);

    // MEMBER_IDD_CHANGED row written; metadata captures previous + new.
    const auditRows = await prisma.organizationAuditLog.findMany({
      where: {
        organizationId: seeded.organization.id,
        event: "MEMBER_IDD_CHANGED",
      },
    });
    expect(auditRows).toHaveLength(1);
    const meta = auditRows[0]?.metadata as { previous?: boolean; isIDD?: boolean; bulk?: boolean };
    expect(meta).toMatchObject({ previous: false, isIDD: true, bulk: true });
  });

  it("CSV upload by TEACHER does NOT mutate IDD on an existing student and skips audit", async () => {
    const seeded = await seedOrganization({ slug: "idd-csv-teacher" });
    const teacher = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.TEACHER,
      email: "teacher@workflow.test.example",
    });
    const student = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
      email: "guarded-student@workflow.test.example",
    });

    authAs({
      userId: teacher.user.user.id,
      email: teacher.user.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "TEACHER",
    });

    const form = new FormData();
    form.append(
      "file",
      csvFile([
        ["email", "IDD"],
        ["guarded-student@workflow.test.example", "yes"],
      ]),
    );
    form.append("role", "STUDENT");

    const { POST } = await import("@/app/api/invites/bulk/route");
    const res = await POST(multipartRequest(form));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.results[0].message).toMatch(/requires org admin/i);

    // Student's flag still false, no MEMBER_IDD_CHANGED audit.
    const after = await prisma.organizationMember.findUnique({
      where: { id: student.member.id },
    });
    expect(after?.isIDD).toBe(false);
    const auditRows = await prisma.organizationAuditLog.findMany({
      where: {
        organizationId: seeded.organization.id,
        event: "MEMBER_IDD_CHANGED",
      },
    });
    expect(auditRows).toHaveLength(0);
  });

  // ─── PATCH /idd endpoint ──────────────────────────────────────────────

  it("PATCH /idd flips flag, revokes sessions, and audit row carries targetUserId", async () => {
    const seeded = await seedOrganization({ slug: "idd-patch" });
    const student = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
      email: "patch-student@workflow.test.example",
    });
    await prisma.session.create({
      data: {
        id: "sess_patch_target",
        userId: student.user.user.id,
        token: "tok-patch-target",
        expiresAt: new Date(Date.now() + 86400_000),
        ipAddress: null,
        userAgent: null,
      },
    });

    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "ORG_ADMIN",
    });

    const { PATCH } = await import(
      "@/app/api/curriculum/manage/members/[memberId]/idd/route"
    );
    const res = await PATCH(
      new Request(
        `http://localhost:3000/api/curriculum/manage/members/${student.member.id}/idd`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ isIDD: true }),
        },
      ),
      { params: Promise.resolve({ memberId: student.member.id }) },
    );
    expect(res.status).toBe(200);

    // Membership flipped + sessions revoked.
    const refreshed = await prisma.organizationMember.findUnique({
      where: { id: student.member.id },
    });
    expect(refreshed?.isIDD).toBe(true);
    const remaining = await prisma.session.findMany({
      where: { userId: student.user.user.id },
    });
    expect(remaining).toHaveLength(0);

    // Audit row exists, and crucially has targetUserId set so the feed
    // can render the student's email rather than "(unknown user)".
    const auditRows = await prisma.organizationAuditLog.findMany({
      where: {
        organizationId: seeded.organization.id,
        event: "MEMBER_IDD_CHANGED",
      },
    });
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]?.targetUserId).toBe(student.user.user.id);
    expect(auditRows[0]?.targetUserEmail).toBe(student.user.user.email);
  });
});
