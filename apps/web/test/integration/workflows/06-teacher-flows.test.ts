/**
 * Workflow #6 — Teacher class management.
 *
 * Authentication paths (password sign-in / mock SSO / break-glass) are
 * already covered for the user role in workflow 03 — those tests don't
 * care about the OrganizationMember role of the user, so they exercise
 * the same code path for teachers and students alike. This file focuses
 * on the post-sign-in capability surface a TEACHER actually has.
 *
 * Endpoints exercised:
 *   - POST /api/curriculum/classes — teachers create their own class.
 *     The route auto-assigns the caller as teacher when role=TEACHER.
 *   - GET  /api/curriculum/classes — only the teacher's OWN classes are
 *     returned (org-admins see all org classes; teachers see theirs).
 *   - GET  /api/curriculum/classes/[classId]/students — teacher views the
 *     roster of their own class. Cross-class is rejected with 403.
 *   - POST /api/curriculum/classes/[classId]/students — teacher enrolls
 *     students into their own class.
 *
 * Documented gaps (no dedicated route exists today):
 *   - Teacher-scoped invite (the org-admin invite endpoint is the only
 *     one that exists; teachers can't issue invites without first
 *     becoming ORG_ADMIN). Tests below have ORG_ADMIN issue invites and
 *     the teacher operates on a pre-seeded roster.
 *   - "Teacher schedules class" — Class.startsAt is just metadata; the
 *     teacher creates a class with a future startsAt and we assert the
 *     row reflects it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OrganizationMemberRole } from "@thorneai/db";
import { NextRequest } from "next/server";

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
} from "./_helpers/seed";

const mockGetUser = vi.mocked(getUser);
const mockGetSession = vi.mocked(getSessionFromCookies);

function authAs(opts: {
  userId: string;
  email: string;
  organizationId: string;
  organizationRole: "TEACHER" | "ORG_ADMIN" | "STUDENT";
}) {
  const session = fakeSession({
    userId: opts.userId,
    email: opts.email,
    organizationId: opts.organizationId,
    organizationRole: opts.organizationRole,
  });
  mockGetUser.mockResolvedValue({
    userId: opts.userId,
    email: opts.email,
    session: session as never,
  });
  mockGetSession.mockResolvedValue(session as never);
}

describe("Workflow 06 — teacher class management", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
    vi.clearAllMocks();
  });

  it("teacher creates their own class — teacherId equals their userId", async () => {
    const seeded = await seedOrganization({
      slug: "tch-create",
      withTeacher: true,
    });
    authAs({
      userId: seeded.teacher!.user.id,
      email: seeded.teacher!.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "TEACHER",
    });

    const { POST } = await import("@/app/api/curriculum/classes/route");
    const res = await POST(
      new NextRequest("http://localhost:3000/api/curriculum/classes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Teacher's Class",
          description: "First period",
        }),
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    const cls = await prisma.class.findUniqueOrThrow({
      where: { id: body.data.classId },
    });
    expect(cls.teacherId).toBe(seeded.teacher!.user.id);
    expect(cls.organizationId).toBe(seeded.organization.id);
  });

  it("teacher's GET /api/curriculum/classes returns only THEIR classes (not other teachers' classes)", async () => {
    const seeded = await seedOrganization({
      slug: "tch-listfilter",
      withTeacher: true,
    });
    // A second teacher with their own class.
    const teacher2 = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.TEACHER,
    });

    const { cls: clsMine } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: seeded.teacher!.user.id,
      name: "Teacher 1's Class",
    });
    const { cls: clsTheirs } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: teacher2.user.user.id,
      name: "Teacher 2's Class",
    });

    authAs({
      userId: seeded.teacher!.user.id,
      email: seeded.teacher!.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "TEACHER",
    });

    const { GET } = await import("@/app/api/curriculum/classes/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    const ids = (body.data as { id: string }[]).map((c) => c.id);
    expect(ids).toContain(clsMine.id);
    expect(ids).not.toContain(clsTheirs.id);
  });

  it("teacher can list their own class's roster via GET .../students", async () => {
    const seeded = await seedOrganization({
      slug: "tch-roster",
      withTeacher: true,
    });
    const student = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
    });
    const { cls } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: seeded.teacher!.user.id,
      studentIds: [student.user.user.id],
    });

    authAs({
      userId: seeded.teacher!.user.id,
      email: seeded.teacher!.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "TEACHER",
    });

    const { GET } = await import(
      "@/app/api/curriculum/classes/[classId]/students/route"
    );
    const res = await GET(
      new NextRequest(
        `http://localhost:3000/api/curriculum/classes/${cls.id}/students`,
      ),
      { params: Promise.resolve({ classId: cls.id }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect((body.data as { userId: string }[]).map((s) => s.userId)).toContain(
      student.user.user.id,
    );
  });

  it("teacher cannot view another teacher's class roster (403)", async () => {
    const seeded = await seedOrganization({
      slug: "tch-cross",
      withTeacher: true,
    });
    const teacher2 = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.TEACHER,
    });
    const { cls: foreignClass } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: teacher2.user.user.id,
    });

    authAs({
      userId: seeded.teacher!.user.id,
      email: seeded.teacher!.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "TEACHER",
    });

    const { GET } = await import(
      "@/app/api/curriculum/classes/[classId]/students/route"
    );
    const res = await GET(
      new NextRequest(
        `http://localhost:3000/api/curriculum/classes/${foreignClass.id}/students`,
      ),
      { params: Promise.resolve({ classId: foreignClass.id }) },
    );
    expect(res.status).toBe(403);
  });

  it("teacher enrolls students into their own class via POST .../students", async () => {
    const seeded = await seedOrganization({
      slug: "tch-enroll",
      withTeacher: true,
    });
    const studentA = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
      email: "tch-stu-a@workflow.test.example",
    });
    const studentB = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
      email: "tch-stu-b@workflow.test.example",
    });

    const { cls } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: seeded.teacher!.user.id,
    });

    authAs({
      userId: seeded.teacher!.user.id,
      email: seeded.teacher!.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "TEACHER",
    });

    const { POST } = await import(
      "@/app/api/curriculum/classes/[classId]/students/route"
    );
    const res = await POST(
      new NextRequest(
        `http://localhost:3000/api/curriculum/classes/${cls.id}/students`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            emails: [studentA.user.user.email, studentB.user.user.email],
          }),
        },
      ),
      { params: Promise.resolve({ classId: cls.id }) },
    );
    expect(res.status).toBe(201);

    const enrollments = await prisma.classEnrollment.findMany({
      where: { classId: cls.id, isActive: true },
    });
    expect(enrollments.map((e) => e.studentId).sort()).toEqual(
      [studentA.user.user.id, studentB.user.user.id].sort(),
    );
  });

  it("teacher schedules a class with a future startsAt (the row reflects it)", async () => {
    const seeded = await seedOrganization({
      slug: "tch-schedule",
      withTeacher: true,
    });
    authAs({
      userId: seeded.teacher!.user.id,
      email: seeded.teacher!.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "TEACHER",
    });

    const future = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    const { POST } = await import("@/app/api/curriculum/classes/route");
    const res = await POST(
      new NextRequest("http://localhost:3000/api/curriculum/classes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Future Class",
          startsAt: future.toISOString(),
        }),
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    const cls = await prisma.class.findUniqueOrThrow({
      where: { id: body.data.classId },
    });
    expect(cls.startsAt?.getTime()).toBe(future.getTime());
  });

  it("STUDENT cannot create a class — 403", async () => {
    const seeded = await seedOrganization({
      slug: "tch-stu-rejected",
      withStudent: true,
    });
    authAs({
      userId: seeded.student!.user.id,
      email: seeded.student!.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "STUDENT",
    });

    const { POST } = await import("@/app/api/curriculum/classes/route");
    const res = await POST(
      new NextRequest("http://localhost:3000/api/curriculum/classes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Forbidden Class" }),
      }),
    );
    expect(res.status).toBe(403);
  });
});
