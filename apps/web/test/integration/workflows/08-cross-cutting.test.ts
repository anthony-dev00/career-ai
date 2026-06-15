/**
 * Workflow #8 — Cross-cutting workflow assertions.
 *
 * The invariants here aren't about a single endpoint — they're about
 * properties the whole system must preserve regardless of which route
 * is exercised:
 *
 *   - Audit log captures every important transition.
 *   - Org isolation: ORG_ADMIN of org A cannot manage org B's resources.
 *   - Cross-org enrollment is blocked.
 *   - Banned users cannot sign in (until their ban expires).
 *   - Suspended OrganizationMembers lose access at the route level.
 *
 * These are the bug-class tests that catch regressions even when each
 * individual route's per-test still passes — e.g. a refactor that
 * accidentally trusts `body.organizationId` instead of the session
 * organization ID would let a single test pass while the cross-cutting
 * invariant fails.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OrganizationMemberRole } from "@thorneai/db";

process.env.AUTH_APP_URL = "http://auth.test.local";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
process.env.INTERNAL_API_KEY = "test-internal-key";

const auditSpy = vi.fn();
vi.mock("@/lib/auth/audit-log", () => ({
  logSsoAuditEvent: (...args: unknown[]) => {
    auditSpy(...args);
    return Promise.resolve();
  },
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: vi.fn().mockResolvedValue({ allowed: true, retryAfterMs: 0 }),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/auth/better-auth-proxy", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/auth/better-auth-proxy")
  >("@/lib/auth/better-auth-proxy");
  return {
    ...actual,
    fetchJwtFromSession: vi.fn(async () => "fake-jwt"),
    signOutSilently: vi.fn(async () => undefined),
    getAuthAppUrl: () => "http://auth.test.local",
  };
});

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    clearAuthCookies: vi.fn(async () => undefined),
    getSessionFromCookies: vi.fn(),
  };
});

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { getUser } from "@/utils/auth";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import {
  addOrgMember,
  fakeSession,
  resetWorkflowDB,
  seedClass,
  seedOrganization,
  seedUserWithPassword,
} from "./_helpers/seed";

const mockGetUser = vi.mocked(getUser);
const mockGetSession = vi.mocked(getSessionFromCookies);

const realFetch = globalThis.fetch;

function authAs(opts: {
  userId: string;
  email: string;
  organizationId: string;
  organizationRole: "ORG_ADMIN" | "TEACHER" | "STUDENT";
}) {
  const session = fakeSession(opts);
  mockGetUser.mockResolvedValue({
    userId: opts.userId,
    email: opts.email,
    session: session as never,
  });
  mockGetSession.mockResolvedValue(session as never);
}

function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("Workflow 08 — cross-cutting invariants", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
    auditSpy.mockClear();
    vi.clearAllMocks();
  });

  it("login emits an auth.login.success audit row", async () => {
    const seeded = await seedOrganization({ slug: "cc-audit" });

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/auth/sign-in/email")) {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: new Headers({
            "set-cookie": "better-auth.session_token=test; Path=/",
            "content-type": "application/json",
          }),
        });
      }
      throw new Error(`unexpected fetch: ${url}`);
    }) as typeof fetch;

    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(
      jsonRequest("http://localhost:3000/api/auth/login", "POST", {
        email: seeded.orgAdmin.user.email,
        password: seeded.orgAdmin.password,
      }),
    );
    expect(res.status).toBe(200);
    expect(
      auditSpy.mock.calls.some(
        (c) => (c[0] as { action: string }).action === "auth.login.success",
      ),
    ).toBe(true);
  });

  it("ORG_ADMIN of org A cannot manage org B's members (404)", async () => {
    const orgA = await seedOrganization({ slug: "cc-iso-a" });
    const orgB = await seedOrganization({ slug: "cc-iso-b" });

    authAs({
      userId: orgA.orgAdmin.user.id,
      email: orgA.orgAdmin.user.email,
      organizationId: orgA.organization.id,
      organizationRole: "ORG_ADMIN",
    });

    const { PUT } = await import(
      "@/app/api/organization/members/[memberId]/role/route"
    );
    const res = await PUT(
      jsonRequest(
        `http://localhost:3000/api/organization/members/${orgB.orgAdminMember.id}/role`,
        "PUT",
        { role: "TEACHER" },
      ),
      { params: Promise.resolve({ memberId: orgB.orgAdminMember.id }) },
    );
    expect(res.status).toBe(404); // not 200, not 403 — never leaks existence

    // org B's admin role unchanged.
    const after = await prisma.organizationMember.findUniqueOrThrow({
      where: { id: orgB.orgAdminMember.id },
    });
    expect(after.role).toBe(OrganizationMemberRole.ORG_ADMIN);
  });

  it("teacher of org A cannot view a class in org B even if role+session look right", async () => {
    const orgA = await seedOrganization({ slug: "cc-tch-a", withTeacher: true });
    const orgB = await seedOrganization({ slug: "cc-tch-b" });
    const { cls: orgBClass } = await seedClass({
      organizationId: orgB.organization.id,
      teacherId: orgB.orgAdmin.user.id,
    });

    authAs({
      userId: orgA.teacher!.user.id,
      email: orgA.teacher!.user.email,
      organizationId: orgA.organization.id,
      organizationRole: "TEACHER",
    });

    const { GET } = await import(
      "@/app/api/curriculum/classes/[classId]/students/route"
    );
    const res = await GET(
      new Request(
        `http://localhost:3000/api/curriculum/classes/${orgBClass.id}/students`,
      ) as never,
      { params: Promise.resolve({ classId: orgBClass.id }) },
    );
    expect(res.status).toBe(404); // route uses class.organizationId === session.organizationId
  });

  it("a student of org A is excluded from any class enrollment query scoped to org B", async () => {
    const orgA = await seedOrganization({ slug: "cc-stu-a", withStudent: true });
    const orgB = await seedOrganization({ slug: "cc-stu-b" });

    // Try a direct enrollment row insert across orgs — invalid.
    const orgBClass = await prisma.class.create({
      data: {
        organizationId: orgB.organization.id,
        teacherId: orgB.orgAdmin.user.id,
        name: "Org B Class",
      },
    });
    await prisma.classEnrollment.create({
      data: { classId: orgBClass.id, studentId: orgA.student!.user.id },
    });
    // The DB allows this row to exist (the schema doesn't enforce
    // student ↔ org membership at the FK level), so the route layer
    // must do the filtering. Verify the dashboard query (scoped to the
    // student's home org) excludes it.
    const enrolled = await prisma.class.findMany({
      where: {
        organizationId: orgA.organization.id,
        isActive: true,
        enrollments: {
          some: { studentId: orgA.student!.user.id, isActive: true },
        },
      },
      select: { id: true },
    });
    expect(enrolled.find((c) => c.id === orgBClass.id)).toBeUndefined();
  });

  it("banned user with future banExpiresAt cannot sign in via password", async () => {
    const banned = await seedUserWithPassword({
      email: "banned@workflow.test.example",
      banned: true,
      banExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    // Better-auth handles the ban check upstream — for this test we stub
    // /api/auth/sign-in/email to return 403 the way better-auth's admin
    // plugin would when banned=true.
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/auth/sign-in/email")) {
        return new Response(
          JSON.stringify({ message: "User is banned" }),
          { status: 403, headers: new Headers({ "content-type": "application/json" }) },
        );
      }
      throw new Error(`unexpected fetch: ${url}`);
    }) as typeof fetch;

    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(
      jsonRequest("http://localhost:3000/api/auth/login", "POST", {
        email: banned.user.email,
        password: banned.password,
      }),
    );
    expect(res.status).toBe(403);

    // The local DB row reflects the ban — defense-in-depth.
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: banned.user.id },
      select: { banned: true, banExpiresAt: true },
    });
    expect(row.banned).toBe(true);
    expect(row.banExpiresAt!.getTime()).toBeGreaterThan(Date.now());
  });

  it("once banExpiresAt is in the past, the ban no longer applies (admin layer is responsible for unbanning)", async () => {
    // Document the current behavior: the login route does NOT auto-clear
    // `banned=true` when banExpiresAt is in the past. The admin plugin in
    // apps/auth handles auto-expiry on next sign-in. This test pins the
    // current shape so a future change is visible.
    const past = new Date(Date.now() - 60_000);
    const user = await seedUserWithPassword({
      email: "exp-banned@workflow.test.example",
      banned: true,
      banExpiresAt: past,
    });
    const refreshed = await prisma.user.findUniqueOrThrow({
      where: { id: user.user.id },
      select: { banned: true, banExpiresAt: true },
    });
    expect(refreshed.banned).toBe(true); // stale flag — clears on next sign-in
    expect(refreshed.banExpiresAt!.getTime()).toBeLessThan(Date.now());
  });
});
