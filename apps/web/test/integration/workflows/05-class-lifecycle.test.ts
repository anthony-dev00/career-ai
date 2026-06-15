/**
 * Workflow #5 — Class lifecycle as ORG_ADMIN.
 *
 * Exercises:
 *   - POST /api/curriculum/classes — create a class.
 *   - PUT  /api/organization/classes/[classId]/teacher — assign teacher.
 *     Asserts cross-org rejection (403) and STUDENT-as-teacher rejection (400).
 *   - POST /api/curriculum/classes/[classId]/students — enroll students.
 *   - DB-level scheduling assertion: a class with `startsAt` in the future is
 *     "scheduled"; manipulating the start date past `now` makes it active.
 *   - Student-side dashboard query: enrolled active classes are visible.
 *
 * Routes covered live in apps/web. The class-create route doesn't take a
 * curriculum template by default — the templateId path requires a published
 * `CurriculumTemplate` row, which we skip here as a documented gap.
 *
 * The "auto-start when startsAt passes" logic in the existing schema is
 * implicit: `Class.isActive` is the gate, `startsAt` is metadata. There's
 * no scheduled job that flips isActive based on startsAt — students see
 * an enrolled class on their dashboard query as soon as `isActive=true`
 * regardless of `startsAt`. We assert the current behavior.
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

import { getSessionFromCookies } from "@/lib/auth";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

import {
  addOrgMember,
  fakeSession,
  resetWorkflowDB,
  seedClass,
  seedOrganization,
} from "./_helpers/seed";

const mockGetSession = vi.mocked(getSessionFromCookies);
const mockGetUser = vi.mocked(getUser);

function authAs(opts: {
  userId: string;
  email: string;
  organizationId: string;
  organizationRole?: "ORG_ADMIN" | "TEACHER" | "STUDENT" | null;
}) {
  const session = fakeSession({
    userId: opts.userId,
    email: opts.email,
    organizationId: opts.organizationId,
    organizationRole: opts.organizationRole ?? "ORG_ADMIN",
  });
  mockGetSession.mockResolvedValue(session as never);
  mockGetUser.mockResolvedValue({
    userId: opts.userId,
    email: opts.email,
    session: session as never,
  });
}

function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Workflow 05 — class lifecycle", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
    vi.clearAllMocks();
  });

  it("ORG_ADMIN creates a class without a curriculum template", async () => {
    const seeded = await seedOrganization({ slug: "cl-create" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });

    // Note: createClassWithTemplateSchema rejects `grade` without `templateId`
    // (the .refine on the schema), so we omit grade for this test. Class
    // create + grade + template path is exercised separately in the
    // existing curriculum integration suite.
    const { POST } = await import("@/app/api/curriculum/classes/route");
    const res = await POST(
      new NextRequest("http://localhost:3000/api/curriculum/classes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Algebra I",
          description: "First period",
        }),
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    const classId = body.data.classId as string;

    const cls = await prisma.class.findUniqueOrThrow({ where: { id: classId } });
    expect(cls.organizationId).toBe(seeded.organization.id);
    // The route auto-assigns the caller as teacher on create.
    expect(cls.teacherId).toBe(seeded.orgAdmin.user.id);
    expect(cls.isActive).toBe(true);
  });

  it("ORG_ADMIN assigns a real TEACHER to a class", async () => {
    const seeded = await seedOrganization({
      slug: "cl-teacher-assign",
      withTeacher: true,
    });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });

    const { cls } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: seeded.orgAdmin.user.id,
    });

    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    const res = await PUT(
      jsonRequest(
        `http://localhost:3000/api/organization/classes/${cls.id}/teacher`,
        "PUT",
        { teacherId: seeded.teacher!.user.id },
      ),
      { params: Promise.resolve({ classId: cls.id }) },
    );
    expect(res.status).toBe(200);
    const after = await prisma.class.findUniqueOrThrow({ where: { id: cls.id } });
    expect(after.teacherId).toBe(seeded.teacher!.user.id);
  });

  it("rejects assigning a teacher from another org with 403", async () => {
    const orgA = await seedOrganization({ slug: "cl-cross-a" });
    const orgB = await seedOrganization({
      slug: "cl-cross-b",
      withTeacher: true,
    });
    authAs({
      userId: orgA.orgAdmin.user.id,
      email: orgA.orgAdmin.user.email,
      organizationId: orgA.organization.id,
    });

    const { cls } = await seedClass({
      organizationId: orgA.organization.id,
      teacherId: orgA.orgAdmin.user.id,
    });

    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    const res = await PUT(
      jsonRequest(
        `http://localhost:3000/api/organization/classes/${cls.id}/teacher`,
        "PUT",
        { teacherId: orgB.teacher!.user.id },
      ),
      { params: Promise.resolve({ classId: cls.id }) },
    );
    expect(res.status).toBe(403);
  });

  it("rejects assigning a STUDENT as teacher with 400", async () => {
    const seeded = await seedOrganization({
      slug: "cl-stu-as-teach",
      withStudent: true,
    });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });

    const { cls } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: seeded.orgAdmin.user.id,
    });

    const { PUT } = await import(
      "@/app/api/organization/classes/[classId]/teacher/route"
    );
    const res = await PUT(
      jsonRequest(
        `http://localhost:3000/api/organization/classes/${cls.id}/teacher`,
        "PUT",
        { teacherId: seeded.student!.user.id },
      ),
      { params: Promise.resolve({ classId: cls.id }) },
    );
    expect(res.status).toBe(400);
  });

  it("ORG_ADMIN enrolls students by email; ClassEnrollment rows are created", async () => {
    const seeded = await seedOrganization({ slug: "cl-enroll" });

    // Add three STUDENT members.
    const s1 = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
      email: "stu-a@workflow.test.example",
    });
    const s2 = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
      email: "stu-b@workflow.test.example",
    });
    const s3 = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
      email: "stu-c@workflow.test.example",
    });

    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });

    const { cls } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: seeded.orgAdmin.user.id,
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
            emails: [
              s1.user.user.email,
              s2.user.user.email,
              s3.user.user.email,
            ],
          }),
        },
      ),
      { params: Promise.resolve({ classId: cls.id }) },
    );
    expect(res.status).toBe(201);

    const enrollments = await prisma.classEnrollment.findMany({
      where: { classId: cls.id, isActive: true },
    });
    expect(enrollments).toHaveLength(3);
    const enrolledStudentIds = new Set(enrollments.map((e) => e.studentId));
    expect(enrolledStudentIds.has(s1.user.user.id)).toBe(true);
    expect(enrolledStudentIds.has(s2.user.user.id)).toBe(true);
    expect(enrolledStudentIds.has(s3.user.user.id)).toBe(true);
  });

  it("class with future startsAt is created and remains discoverable", async () => {
    const seeded = await seedOrganization({ slug: "cl-future" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });

    const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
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
    if (res.status !== 201) {
      const txt = await res.clone().text();
      throw new Error(`expected 201, got ${res.status}: ${txt}`);
    }
    expect(res.status).toBe(201);
    const body = await res.json();
    const cls = await prisma.class.findUniqueOrThrow({
      where: { id: body.data.classId },
    });
    expect(cls.startsAt).not.toBeNull();
    expect(cls.startsAt!.getTime()).toBeGreaterThan(Date.now());
    expect(cls.isActive).toBe(true);
  });

  it("manipulating Class.startsAt to the past does not auto-flip isActive — schema invariant", async () => {
    // Document current behavior: there's no scheduled worker tied to startsAt
    // that flips isActive. Tests that depend on auto-start should drive
    // through the explicit isActive update, not wall-clock time.
    const seeded = await seedOrganization({ slug: "cl-pastdate" });
    const { cls } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: seeded.orgAdmin.user.id,
      startsAt: new Date(Date.now() + 10_000),
    });
    expect(cls.isActive).toBe(true); // already active on create

    await prisma.class.update({
      where: { id: cls.id },
      data: { startsAt: new Date(Date.now() - 1_000) },
    });
    const after = await prisma.class.findUniqueOrThrow({ where: { id: cls.id } });
    expect(after.isActive).toBe(true); // unchanged — no auto-flip
  });

  it("students see enrolled active classes on their dashboard query", async () => {
    const seeded = await seedOrganization({ slug: "cl-dashboard" });
    const student = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
    });
    const { cls } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: seeded.orgAdmin.user.id,
      studentIds: [student.user.user.id],
    });

    // Direct DB query mirrors what the student dashboard executes.
    const enrolledClasses = await prisma.class.findMany({
      where: {
        organizationId: seeded.organization.id,
        isActive: true,
        enrollments: { some: { studentId: student.user.user.id, isActive: true } },
      },
      select: { id: true, name: true },
    });
    expect(enrolledClasses).toHaveLength(1);
    expect(enrolledClasses[0].id).toBe(cls.id);
  });

  it("inactive classes are excluded from the student dashboard query", async () => {
    const seeded = await seedOrganization({ slug: "cl-inactive" });
    const student = await addOrgMember({
      organizationId: seeded.organization.id,
      role: OrganizationMemberRole.STUDENT,
    });
    const { cls } = await seedClass({
      organizationId: seeded.organization.id,
      teacherId: seeded.orgAdmin.user.id,
      studentIds: [student.user.user.id],
    });

    await prisma.class.update({
      where: { id: cls.id },
      data: { isActive: false },
    });

    const enrolled = await prisma.class.findMany({
      where: {
        organizationId: seeded.organization.id,
        isActive: true,
        enrollments: { some: { studentId: student.user.user.id, isActive: true } },
      },
    });
    expect(enrolled).toHaveLength(0);
  });
});
