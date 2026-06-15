/**
 * Integration test for `POST /curriculum/classes/[classId]/enroll`.
 *
 * Replaces `apps/web/test/dashboard/unit/api/curriculum/class-enroll-route.test.ts`,
 * which mocked Prisma, `validateClassAccess`, and `cloneTemplateToClass`. The
 * old test verified response codes but could not confirm that
 *   - role lookup (TEACHER vs ORG_ADMIN vs STUDENT) actually goes through
 *     OrganizationMember,
 *   - the class-org-tenant check uses the right column,
 *   - `ClassCurriculum` is created by the clone path (which validates the
 *     unique constraint that drives the 409).
 *
 * This test uses a real database through a small inline fixture (a published
 * template with one unit → week → lesson is enough to exercise the clone
 * path). The clone internals have their own dedicated unit coverage in
 * `test/dashboard/unit/lib/curriculum/clone.test.ts`; here we only assert
 * that the route wires everything up correctly.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

import { POST } from "@/app/api/curriculum/classes/[classId]/enroll/route";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

const mockGetUser = vi.mocked(getUser);

type Fixture = {
  org: { id: string };
  otherOrg: { id: string };
  teacher: { id: string };
  otherTeacher: { id: string };
  orgAdmin: { id: string };
  student: { id: string };
  class: { id: string };
  template: { id: string };
};

function uniq(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

async function makeFixture(): Promise<Fixture> {
  const tokenStartDate = new Date();

  const [org, otherOrg] = await Promise.all([
    prisma.organization.create({
      data: {
        name: "Enroll Org",
        slug: uniq("enroll-org"),
        tokenStartDate,
      },
    }),
    prisma.organization.create({
      data: {
        name: "Enroll OtherOrg",
        slug: uniq("enroll-otherorg"),
        tokenStartDate,
      },
    }),
  ]);

  const [teacher, otherTeacher, orgAdmin, student] = await Promise.all([
    prisma.user.create({
      data: {
        email: `${uniq("teacher")}@test.example`,
        activeOrganizationId: org.id,
      },
    }),
    prisma.user.create({
      data: {
        email: `${uniq("other-teacher")}@test.example`,
        activeOrganizationId: org.id,
      },
    }),
    prisma.user.create({
      data: {
        email: `${uniq("admin")}@test.example`,
        activeOrganizationId: org.id,
      },
    }),
    prisma.user.create({
      data: {
        email: `${uniq("student")}@test.example`,
        activeOrganizationId: org.id,
      },
    }),
  ]);

  await prisma.organizationMember.createMany({
    data: [
      {
        organizationId: org.id,
        userId: teacher.id,
        role: "TEACHER",
        status: "ACTIVE",
      },
      {
        organizationId: org.id,
        userId: otherTeacher.id,
        role: "TEACHER",
        status: "ACTIVE",
      },
      {
        organizationId: org.id,
        userId: orgAdmin.id,
        role: "ORG_ADMIN",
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

  const klass = await prisma.class.create({
    data: {
      name: "Enroll Test Class",
      organizationId: org.id,
      teacherId: teacher.id,
      grade: 9,
      isActive: true,
    },
  });

  // Minimal published template that cloneTemplateToClass can actually clone.
  const template = await prisma.curriculumTemplate.create({
    data: {
      name: "Template A",
      slug: uniq("tpl"),
      modelType: "SIX_WEEK",
      totalWeeks: 1,
      daysPerWeek: 2,
      familySlug: uniq("fam-main"),
      isPublished: true,
      units: {
        create: {
          name: "Unit 1",
          order: 1,
          weeks: {
            create: {
              weekNumber: 1,
              title: "Week 1",
              order: 1,
              lessons: {
                create: {
                  title: "Lesson 1",
                  order: 1,
                  grade: 9,
                },
              },
            },
          },
        },
      },
    },
    select: { id: true },
  });

  return {
    org,
    otherOrg,
    teacher,
    otherTeacher,
    orgAdmin,
    student,
    class: klass,
    template,
  };
}

function authAs(opts: { userId: string | null; organizationId: string | null }): void {
  mockGetUser.mockResolvedValue({
    userId: opts.userId,
    email: opts.userId ? `${opts.userId}@test.example` : null,
    session: opts.userId
      ? ({
          user: {
            id: opts.userId,
            organizationId: opts.organizationId,
            email: `${opts.userId}@test.example`,
          },
        } as never)
      : null,
  });
}

function makeRequest(classId: string, body: unknown): NextRequest {
  return new NextRequest(
    `http://localhost/api/curriculum/classes/${classId}/enroll`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
  );
}

async function invoke(classId: string, body: unknown) {
  return POST(makeRequest(classId, body), {
    params: Promise.resolve({ classId }),
  });
}

describe("POST /curriculum/classes/[classId]/enroll (integration)", () => {
  let fx: Fixture;

  beforeEach(async () => {
    vi.clearAllMocks();
    fx = await makeFixture();
  });

  describe("access control", () => {
    it("returns 401 when unauthenticated", async () => {
      authAs({ userId: null, organizationId: null });
      const res = await invoke(fx.class.id, { templateId: fx.template.id });
      expect(res.status).toBe(401);
    });

    it("returns 403 when the user is a STUDENT", async () => {
      authAs({ userId: fx.student.id, organizationId: fx.org.id });
      const res = await invoke(fx.class.id, { templateId: fx.template.id });
      expect(res.status).toBe(403);
    });

    it("returns 403 when a TEACHER tries to enroll a class they don't own", async () => {
      authAs({ userId: fx.otherTeacher.id, organizationId: fx.org.id });
      const res = await invoke(fx.class.id, { templateId: fx.template.id });
      expect(res.status).toBe(403);
    });

    it("returns 400 when no active organization is selected", async () => {
      authAs({ userId: fx.teacher.id, organizationId: null });
      const res = await invoke(fx.class.id, { templateId: fx.template.id });
      expect(res.status).toBe(400);
    });
  });

  describe("validation and lookups", () => {
    beforeEach(() => {
      authAs({ userId: fx.teacher.id, organizationId: fx.org.id });
    });

    it("returns 400 on invalid JSON", async () => {
      const res = await invoke(fx.class.id, "not-json");
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid JSON in request body" });
    });

    it("returns 400 when templateId is missing", async () => {
      const res = await invoke(fx.class.id, {});
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe("Invalid request");
    });

    it("returns 404 when the class lives in another organization", async () => {
      const foreignClass = await prisma.class.create({
        data: {
          name: "Foreign",
          organizationId: fx.otherOrg.id,
          teacherId: fx.teacher.id,
          grade: 9,
          isActive: true,
        },
      });
      const res = await invoke(foreignClass.id, { templateId: fx.template.id });
      expect(res.status).toBe(404);
    });

    it("returns 404 when the class is inactive", async () => {
      await prisma.class.update({
        where: { id: fx.class.id },
        data: { isActive: false },
      });
      const res = await invoke(fx.class.id, { templateId: fx.template.id });
      expect(res.status).toBe(404);
    });

    it("returns 404 when the template is not published", async () => {
      const unpublished = await prisma.curriculumTemplate.create({
        data: {
          name: "Unpublished",
          slug: uniq("tpl-unpub"),
          modelType: "SIX_WEEK",
          totalWeeks: 1,
          familySlug: uniq("fam"),
          isPublished: false,
        },
      });
      const res = await invoke(fx.class.id, { templateId: unpublished.id });
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({
        error: "Curriculum template not found.",
      });
    });
  });

  describe("happy path", () => {
    it("returns 201 and creates a ClassCurriculum for the class teacher", async () => {
      authAs({ userId: fx.teacher.id, organizationId: fx.org.id });
      const res = await invoke(fx.class.id, { templateId: fx.template.id });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.templateId).toBe(fx.template.id);
      expect(typeof body.data.classCurriculumId).toBe("string");

      const stored = await prisma.classCurriculum.findUnique({
        where: { classId: fx.class.id },
      });
      expect(stored?.id).toBe(body.data.classCurriculumId);
    });

    it("returns 201 for ORG_ADMIN managing another teacher's class and persists grade", async () => {
      authAs({ userId: fx.orgAdmin.id, organizationId: fx.org.id });
      const res = await invoke(fx.class.id, {
        templateId: fx.template.id,
        grade: 10,
      });
      expect(res.status).toBe(201);
      const klass = await prisma.class.findUnique({
        where: { id: fx.class.id },
        select: { grade: true },
      });
      expect(klass?.grade).toBe(10);
    });

    it("returns 409 when the class already has a curriculum", async () => {
      authAs({ userId: fx.teacher.id, organizationId: fx.org.id });
      const first = await invoke(fx.class.id, { templateId: fx.template.id });
      expect(first.status).toBe(201);

      const second = await invoke(fx.class.id, { templateId: fx.template.id });
      expect(second.status).toBe(409);
      expect(await second.json()).toEqual({
        error: "This class already has an assigned curriculum.",
      });
    });
  });
});
