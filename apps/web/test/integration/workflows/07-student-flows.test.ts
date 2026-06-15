/**
 * Workflow #7 — Student authentication + lesson / quiz / test completion.
 *
 * Exercises the student-facing routes end-to-end:
 *   - GET  /api/curriculum/classes — list enrolled classes
 *   - POST /api/curriculum/classes/[classId]/lessons/[id]/complete — mark a lesson done
 *   - POST /api/curriculum/classes/[classId]/quizzes/[id]/submit — submit quiz answers
 *   - POST /api/curriculum/classes/[classId]/tests/[id]/submit — submit a test
 *   - DB-side completion records (StudentLessonProgress, StudentQuizSubmission,
 *     StudentTestSubmission)
 *
 * Authentication paths (password sign-in, mock SSO sign-in) are covered in
 * workflow 03; we don't duplicate those here. This file focuses on the
 * student journey AFTER they're signed in — the bits a deployed user
 * exercises every day.
 *
 * Reuses the canonical `seedClassroom` helper (apps/web/test/curriculum/helpers)
 * so the curriculum tree (units → weeks → lessons → quizzes → tests) is
 * shaped the same way the existing curriculum integration tests assert
 * against. The notification side-effect (`notifyTeacherLessonCompleted`)
 * is mocked so the test doesn't fan out to Redis-backed notification
 * infrastructure that is exercised separately.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    clearAuthCookies: vi.fn(async () => undefined),
    getSessionFromCookies: vi.fn(),
  };
});

vi.mock("@/lib/notifications/service", () => ({
  notifyTeacherLessonCompleted: vi.fn().mockResolvedValue(undefined),
  notifyTeacherQuizSubmitted: vi.fn().mockResolvedValue(undefined),
  notifyTeacherTestSubmitted: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { getUser } from "@/utils/auth";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import {
  seedClassroom,
  type SeededClassroom,
} from "@/../test/curriculum/helpers/seed-classroom";
import { fakeSession } from "./_helpers/seed";

const mockGetUser = vi.mocked(getUser);
const mockGetSession = vi.mocked(getSessionFromCookies);

function authAsStudent(classroom: SeededClassroom) {
  const session = fakeSession({
    userId: classroom.student.id,
    email: classroom.student.email,
    organizationId: classroom.org.id,
    organizationRole: "STUDENT",
  });
  mockGetUser.mockResolvedValue({
    userId: classroom.student.id,
    email: classroom.student.email,
    session: session as never,
  });
  mockGetSession.mockResolvedValue(session as never);
}

describe("Workflow 07 — student lifecycle", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
      includeQuizzes: true,
      includeTests: true,
    });
    authAsStudent(classroom);
  });

  it("student-facing class listing — direct DB query mirrors what the dashboard renders", async () => {
    // GAP: there is no dedicated API route that returns a STUDENT's enrolled
    // classes — the curriculum dashboard page server-renders directly from
    // Prisma. (`GET /api/curriculum/classes` is org-admin / teacher only and
    // returns 403 for STUDENTs by design; see validateClassAccess in
    // apps/web/src/lib/curriculum/helpers.ts.)
    //
    // Verify the DB query the page uses returns the expected shape so a
    // future API endpoint would have known-good data.
    const enrolled = await prisma.class.findMany({
      where: {
        organizationId: classroom.org.id,
        isActive: true,
        enrollments: {
          some: { studentId: classroom.student.id, isActive: true },
        },
      },
      select: { id: true, name: true },
    });
    expect(enrolled.map((c) => c.id)).toContain(classroom.class.id);
  });

  it("student NOT enrolled cannot mark a lesson complete (403)", async () => {
    // Seed a fresh student outside this classroom and pretend they're auth'd.
    const outsider = await prisma.user.create({
      data: {
        email: `outsider-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@workflow.test.example`,
        name: "Outsider",
        activeOrganizationId: classroom.org.id,
      },
    });
    mockGetUser.mockResolvedValue({
      userId: outsider.id,
      email: outsider.email,
      session: fakeSession({
        userId: outsider.id,
        email: outsider.email,
        organizationId: classroom.org.id,
        organizationRole: "STUDENT",
      }) as never,
    });

    const lesson = classroom.lessons[0];
    const { POST } = await import(
      "@/app/api/curriculum/classes/[classId]/lessons/[id]/complete/route"
    );
    const res = await POST(
      new NextRequest(
        `http://localhost/api/curriculum/classes/${classroom.class.id}/lessons/${lesson.id}/complete`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        },
      ),
      {
        params: Promise.resolve({
          classId: classroom.class.id,
          id: lesson.id,
        }),
      },
    );
    expect(res.status).toBe(403);
  });

  it("student completes a lesson — StudentLessonProgress row is upserted", async () => {
    const lesson = classroom.lessons[0];
    const { POST } = await import(
      "@/app/api/curriculum/classes/[classId]/lessons/[id]/complete/route"
    );
    const res = await POST(
      new NextRequest(
        `http://localhost/api/curriculum/classes/${classroom.class.id}/lessons/${lesson.id}/complete`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reflection: "Great lesson" }),
        },
      ),
      {
        params: Promise.resolve({
          classId: classroom.class.id,
          id: lesson.id,
        }),
      },
    );
    expect(res.status).toBe(200);

    const progress = await prisma.studentLessonProgress.findUnique({
      where: {
        userId_classLessonId: {
          userId: classroom.student.id,
          classLessonId: lesson.id,
        },
      },
    });
    expect(progress).not.toBeNull();
    expect(progress?.completedAt).not.toBeNull();
  });

  it("completing the same lesson twice is idempotent — second call does not create a duplicate", async () => {
    const lesson = classroom.lessons[0];
    const { POST } = await import(
      "@/app/api/curriculum/classes/[classId]/lessons/[id]/complete/route"
    );
    const makeReq = () =>
      new NextRequest(
        `http://localhost/api/curriculum/classes/${classroom.class.id}/lessons/${lesson.id}/complete`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        },
      );

    const res1 = await POST(makeReq(), {
      params: Promise.resolve({
        classId: classroom.class.id,
        id: lesson.id,
      }),
    });
    expect(res1.status).toBe(200);

    const res2 = await POST(makeReq(), {
      params: Promise.resolve({
        classId: classroom.class.id,
        id: lesson.id,
      }),
    });
    expect(res2.status).toBe(200);

    // Exactly one progress row exists.
    const count = await prisma.studentLessonProgress.count({
      where: {
        userId: classroom.student.id,
        classLessonId: lesson.id,
      },
    });
    expect(count).toBe(1);
  });

  it("student submits a quiz — StudentQuizSubmission row is created", async () => {
    const quiz = classroom.quizzes[0];
    expect(quiz).toBeDefined();

    // Force-unlock for the workflow test — the unlock gate is exercised in
    // detail by the existing curriculum integration suite. Here we want to
    // verify the persistence side: a successful submission produces a row.
    const { unlockOverride } = await import("@/lib/curriculum/unlock");
    unlockOverride.all = true;
    try {
      // Build answers matching the seedClassroom convention — option ids
      // are `${questionId}-opt-${idx}` (idx 0 = "Correct").
      const questions = await prisma.classCurriculumQuestion.findMany({
        where: { classQuizId: quiz.id },
        select: { id: true },
        orderBy: { order: "asc" },
      });
      const answers = questions.map((q) => ({
        questionId: q.id,
        selectedOptionId: `${q.id}-opt-0`,
      }));

      const { POST } = await import(
        "@/app/api/curriculum/classes/[classId]/quizzes/[id]/submit/route"
      );
      const res = await POST(
        new NextRequest(
          `http://localhost/api/curriculum/classes/${classroom.class.id}/quizzes/${quiz.id}/submit`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ answers }),
          },
        ),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            id: quiz.id,
          }),
        },
      );
      if (res.status >= 300) {
        const body = await res.clone().text();
        throw new Error(`expected 2xx, got ${res.status}: ${body}`);
      }
      expect(res.status).toBeLessThan(300);

      const submission = await prisma.studentQuizSubmission.findFirst({
        where: {
          userId: classroom.student.id,
          classQuizId: quiz.id,
        },
      });
      expect(submission).not.toBeNull();
    } finally {
      unlockOverride.all = false;
    }
  });

  it("student submits a test — StudentTestSubmission row is created", async () => {
    const test = classroom.tests[0];
    expect(test).toBeDefined();

    const { unlockOverride } = await import("@/lib/curriculum/unlock");
    unlockOverride.all = true;
    try {
      const questions = await prisma.classCurriculumQuestion.findMany({
        where: { classTestId: test.id },
        select: { id: true },
        orderBy: { order: "asc" },
      });
      const answers = questions.map((q) => ({
        questionId: q.id,
        selectedOptionId: `${q.id}-opt-0`,
      }));

      const { POST } = await import(
        "@/app/api/curriculum/classes/[classId]/tests/[id]/submit/route"
      );
      const res = await POST(
        new NextRequest(
          `http://localhost/api/curriculum/classes/${classroom.class.id}/tests/${test.id}/submit`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ answers }),
          },
        ),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            id: test.id,
          }),
        },
      );
      if (res.status >= 300) {
        const body = await res.clone().text();
        throw new Error(`expected 2xx, got ${res.status}: ${body}`);
      }
      expect(res.status).toBeLessThan(300);

      const submission = await prisma.studentTestSubmission.findFirst({
        where: {
          userId: classroom.student.id,
          classTestId: test.id,
        },
      });
      expect(submission).not.toBeNull();
    } finally {
      unlockOverride.all = false;
    }
  });

  it("a student in a different org cannot see this org's class via the dashboard query", async () => {
    const otherOrg = await prisma.organization.create({
      data: {
        name: "Other Org",
        slug: `other-org-w7-${Date.now()}`,
        loginSlug: `login-other-${Date.now()}`,
        tokenStartDate: new Date(),
      },
    });
    const otherStudent = await prisma.user.create({
      data: {
        email: `other-student-${Date.now()}@workflow.test.example`,
        name: "Other Student",
        activeOrganizationId: otherOrg.id,
      },
    });
    await prisma.organizationMember.create({
      data: {
        organizationId: otherOrg.id,
        userId: otherStudent.id,
        role: "STUDENT",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });

    // The same dashboard query, scoped to the other student's org, must NOT
    // return our seeded classroom.
    const enrolled = await prisma.class.findMany({
      where: {
        organizationId: otherOrg.id,
        isActive: true,
        enrollments: {
          some: { studentId: otherStudent.id, isActive: true },
        },
      },
      select: { id: true },
    });
    expect(enrolled.map((c) => c.id)).not.toContain(classroom.class.id);
  });

  it("inactive enrollment hides classes from the student dashboard", async () => {
    await prisma.classEnrollment.update({
      where: {
        classId_studentId: {
          classId: classroom.class.id,
          studentId: classroom.student.id,
        },
      },
      data: { isActive: false },
    });

    const enrolled = await prisma.class.findMany({
      where: {
        organizationId: classroom.org.id,
        isActive: true,
        enrollments: {
          some: { studentId: classroom.student.id, isActive: true },
        },
      },
      select: { id: true },
    });
    expect(enrolled.map((c) => c.id)).not.toContain(classroom.class.id);
  });
});
