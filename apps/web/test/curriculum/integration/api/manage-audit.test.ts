/**
 * Integration test for `GET /api/curriculum/manage/audit`.
 *
 * Phase 5 of the audit-logs human-readable rework switched this handler
 * to read from `OrganizationAuditLog` (the org-internal table) instead of
 * `AdminAuditLog`. The fixtures below seed `OrganizationAuditLog` rows
 * directly (still bypassing `emitAuditEvent` because we want fine-grained
 * control over `createdAt` and `category` per row), and assertions check
 * the new humanized response shape (`actorName` from the denormalized
 * column, `action`/`event` aliasing, etc.).
 *
 * Notes:
 *   - The handler defaults `category=curriculum` so the tests inject rows
 *     with that category. A separate test asserts category-default
 *     scoping (i.e. a non-curriculum row in the same org is filtered out).
 *   - Because these rows are inserted via `prisma.organizationAuditLog.create`
 *     directly (not via `emitAuditEvent`), the `actorName` column has to be
 *     supplied explicitly — same pattern the previous test used for
 *     `actionLabel`/`summary`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

import { GET } from "@/app/api/curriculum/manage/audit/route";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

const mockGetUser = vi.mocked(getUser);

type Fixture = {
  org: { id: string; name: string };
  otherOrg: { id: string; name: string };
  admin: { id: string; name: string | null };
  teacher: { id: string; name: string | null };
  student: { id: string; name: string | null };
};

async function makeFixture(): Promise<Fixture> {
  const now = new Date();

  const [org, otherOrg] = await Promise.all([
    prisma.organization.create({
      data: {
        name: "Audit Org",
        slug: `audit-org-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tokenStartDate: now,
      },
    }),
    prisma.organization.create({
      data: {
        name: "Other Org",
        slug: `other-org-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tokenStartDate: now,
      },
    }),
  ]);

  const [admin, teacher, student] = await Promise.all([
    prisma.user.create({
      data: {
        name: "Admin User",
        email: `admin-${org.id}@test.example`,
        activeOrganizationId: org.id,
      },
    }),
    prisma.user.create({
      data: {
        name: "Teacher User",
        email: `teacher-${org.id}@test.example`,
        activeOrganizationId: org.id,
      },
    }),
    prisma.user.create({
      data: {
        name: "Student User",
        email: `student-${org.id}@test.example`,
        activeOrganizationId: org.id,
      },
    }),
  ]);

  await prisma.organizationMember.createMany({
    data: [
      {
        organizationId: org.id,
        userId: admin.id,
        role: "ORG_ADMIN",
        status: "ACTIVE",
      },
      {
        organizationId: org.id,
        userId: teacher.id,
        role: "TEACHER",
        status: "ACTIVE",
      },
      {
        organizationId: org.id,
        userId: student.id,
        role: "STUDENT",
        status: "ACTIVE",
      },
    ],
  });

  return { org, otherOrg, admin, teacher, student };
}

function authAs(userId: string | null): void {
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({ user: { id: userId, email: `${userId}@test.example` } } as never)
      : null,
  });
}

function makeRequest(search = ""): Request {
  return new Request(`http://localhost/api/curriculum/manage/audit${search}`);
}

describe("GET /api/curriculum/manage/audit (integration)", () => {
  let fx: Fixture;

  beforeEach(async () => {
    vi.clearAllMocks();
    fx = await makeFixture();
  });

  describe("access control", () => {
    it("returns 401 when unauthenticated", async () => {
      authAs(null);
      const res = await GET(makeRequest());
      expect(res.status).toBe(401);
    });

    it("returns 403 when the membership is a TEACHER", async () => {
      authAs(fx.teacher.id);
      const res = await GET(makeRequest());
      expect(res.status).toBe(403);
    });

    it("returns 403 when the membership is a STUDENT", async () => {
      authAs(fx.student.id);
      const res = await GET(makeRequest());
      expect(res.status).toBe(403);
    });

    it("returns 403 when the ORG_ADMIN membership is suspended", async () => {
      await prisma.organizationMember.update({
        where: {
          organizationId_userId: {
            organizationId: fx.org.id,
            userId: fx.admin.id,
          },
        },
        data: { suspended: true },
      });
      authAs(fx.admin.id);
      const res = await GET(makeRequest());
      expect(res.status).toBe(403);
    });

    it("returns 200 for an ORG_ADMIN with empty audit log", async () => {
      authAs(fx.admin.id);
      const res = await GET(makeRequest());
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.entries).toEqual([]);
      expect(body.data.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
    });
  });

  describe("query behaviour", () => {
    beforeEach(async () => {
      authAs(fx.admin.id);

      // Seed audit entries spanning two orgs, two events, and three dates.
      // Phase 5 reads from OrganizationAuditLog with `category=curriculum`
      // by default, so every in-scope row uses that category. We insert a
      // single non-curriculum row to assert the category default scopes
      // correctly.
      await prisma.organizationAuditLog.createMany({
        data: [
          {
            actorId: fx.admin.id,
            actorType: "USER",
            organizationId: fx.org.id,
            event: "MEMBER_INVITED",
            category: "curriculum",
            actorName: "Admin User",
            metadata: { email: "s@test.com", target: "invite-1" } as never,
            actionLabel: "Invited member",
            summary: "Admin invited s@test.com",
            createdAt: new Date("2026-02-10T10:00:00Z"),
          },
          {
            actorId: fx.admin.id,
            actorType: "USER",
            organizationId: fx.org.id,
            event: "MEMBER_INVITED",
            category: "curriculum",
            actorName: "Admin User",
            metadata: { target: "invite-2" } as never,
            actionLabel: "Invited member",
            summary: "Admin invited a member",
            createdAt: new Date("2026-03-15T10:00:00Z"),
          },
          {
            actorId: fx.admin.id,
            actorType: "USER",
            organizationId: fx.org.id,
            event: "MEMBER_REMOVED",
            category: "curriculum",
            actorName: "Admin User",
            metadata: { target: "remove-1" } as never,
            actionLabel: "Removed member",
            summary: "Admin removed a member",
            createdAt: new Date("2026-04-01T10:00:00Z"),
          },
          // Different org — must never appear in results.
          {
            actorId: fx.admin.id,
            actorType: "USER",
            organizationId: fx.otherOrg.id,
            event: "MEMBER_INVITED",
            category: "curriculum",
            actorName: "Admin User",
            metadata: { target: "foreign-1" } as never,
            actionLabel: "Invited member",
            summary: "Admin invited a foreign member",
            createdAt: new Date("2026-03-20T10:00:00Z"),
          },
          // Different category — filtered out by category=curriculum default.
          {
            actorId: fx.admin.id,
            actorType: "USER",
            organizationId: fx.org.id,
            event: "AUTH_LOGIN_SUCCESS",
            category: "auth",
            actorName: "Admin User",
            metadata: null as never,
            actionLabel: "Signed in",
            summary: "Admin signed in",
            createdAt: new Date("2026-04-02T10:00:00Z"),
          },
        ],
      });
    });

    it("returns all in-org curriculum entries ordered by createdAt desc with humanized columns", async () => {
      const res = await GET(makeRequest());
      expect(res.status).toBe(200);
      const body = await res.json();

      expect(body.data.pagination.total).toBe(3);
      expect(body.data.entries).toHaveLength(3);
      expect(body.data.entries[0].event).toBe("MEMBER_REMOVED");
      expect(body.data.entries[2].event).toBe("MEMBER_INVITED");
      expect(
        body.data.entries.every(
          (e: { actorName: string }) => e.actorName === "Admin User",
        ),
      ).toBe(true);
      expect(
        body.data.entries.every(
          (e: { category: string }) => e.category === "curriculum",
        ),
      ).toBe(true);
      // Other-org rows are excluded.
      expect(
        body.data.entries.find((e: { metadata: { target?: string } | null }) =>
          e.metadata && e.metadata.target === "foreign-1",
        ),
      ).toBeUndefined();
      // Auth-category rows are excluded by the default category filter.
      expect(
        body.data.entries.find((e: { event: string }) => e.event === "AUTH_LOGIN_SUCCESS"),
      ).toBeUndefined();
    });

    it("filters by event (action param)", async () => {
      const res = await GET(makeRequest("?action=MEMBER_REMOVED"));
      const body = await res.json();
      expect(body.data.pagination.total).toBe(1);
      expect(body.data.entries).toHaveLength(1);
      expect(body.data.entries[0].action).toBe("MEMBER_REMOVED");
      expect(body.data.entries[0].event).toBe("MEMBER_REMOVED");
    });

    it("filters by date range with end-of-day normalization", async () => {
      const res = await GET(makeRequest("?from=2026-03-01&to=2026-03-31"));
      const body = await res.json();
      expect(body.data.pagination.total).toBe(1);
      expect(body.data.entries[0].metadata.target).toBe("invite-2");
    });

    it("supports pagination", async () => {
      const page1 = await (await GET(makeRequest("?limit=2&page=1"))).json();
      const page2 = await (await GET(makeRequest("?limit=2&page=2"))).json();

      expect(page1.data.entries).toHaveLength(2);
      expect(page2.data.entries).toHaveLength(1);
      expect(page1.data.pagination.totalPages).toBe(2);

      const page1Ids = page1.data.entries.map((e: { id: string }) => e.id);
      const page2Ids = page2.data.entries.map((e: { id: string }) => e.id);
      expect(page1Ids).not.toEqual(expect.arrayContaining(page2Ids));
    });

    it("returns 400 on invalid query parameters", async () => {
      const res = await GET(makeRequest("?page=0"));
      expect(res.status).toBe(400);
    });

    it("supports overriding category param to read auth rows", async () => {
      const res = await GET(makeRequest("?category=auth"));
      const body = await res.json();
      expect(body.data.pagination.total).toBe(1);
      expect(body.data.entries[0].event).toBe("AUTH_LOGIN_SUCCESS");
      expect(body.data.entries[0].category).toBe("auth");
    });
  });
});
