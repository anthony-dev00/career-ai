/**
 * Integration test for `GET /curriculum/classes/[classId]/units/[id]`.
 *
 * Replaces `apps/web/test/curriculum/unit/api/unit-detail.test.ts`, which
 * stubbed every Prisma call and never exercised the deep select (weeks →
 * lessons → progress, weeks → quiz → submissions, weeks → test → submissions).
 * This integration test verifies:
 *   - auth + enrollment + teacher + org-admin access paths,
 *   - the real nested query resolves against a live database,
 *   - `lessonsCompleted` counts only COMPLETED progress rows for the user,
 *   - `quizScore` / `testScore` reflect the *latest* submission per user.
 *
 * Still mocked:
 *   - `@/lib/auth/server` — we control identity + session claims
 *     (organizationId, organizationRole) directly, because session is a
 *     NextAuth cookie concern, not something this route touches in the DB.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getUser: vi.fn(),
}));

import { GET } from "@/app/api/curriculum/classes/[classId]/units/[id]/route";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";

import {
  completeAllLessonsInUnit,
  seedClassroom,
  type SeededClassroom,
} from "../../helpers/seed-classroom";

const mockGetUser = vi.mocked(getUser);

interface SessionOverrides {
  userId: string | null;
  organizationId?: string | null;
  organizationRole?: string | null;
}

function authAs({ userId, organizationId, organizationRole }: SessionOverrides): void {
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId: organizationId ?? null,
            organizationRole: organizationRole ?? null,
          },
        } as never)
      : null,
  });
}

async function invoke(classroom: SeededClassroom, unitId: string) {
  return GET(new Request("http://localhost/unused"), {
    params: Promise.resolve({ classId: classroom.class.id, id: unitId }),
  });
}

describe("GET /curriculum/classes/[classId]/units/[id] (integration)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 2,
      lessonsPerWeek: 2,
      includeQuizzes: true,
      includeTests: true,
      questionsPerAssessment: 1,
    });
  });

  describe("access control", () => {
    it("returns 401 when unauthenticated", async () => {
      authAs({ userId: null });
      const unitId = classroom.byUnitOrder.get(0)!.unit.id;
      const response = await invoke(classroom, unitId);
      expect(response.status).toBe(401);
    });

    it("returns 403 when a non-enrolled user hits the endpoint", async () => {
      const outsider = await prisma.user.create({
        data: { email: `outsider-${classroom.class.id}@test.example` },
      });
      authAs({
        userId: outsider.id,
        organizationId: classroom.org.id,
        organizationRole: "STUDENT",
      });

      const unitId = classroom.byUnitOrder.get(0)!.unit.id;
      const response = await invoke(classroom, unitId);
      expect(response.status).toBe(403);
    });

    it("returns 403 when the student's enrollment is inactive", async () => {
      await prisma.classEnrollment.update({
        where: {
          classId_studentId: {
            classId: classroom.class.id,
            studentId: classroom.student.id,
          },
        },
        data: { isActive: false },
      });

      authAs({
        userId: classroom.student.id,
        organizationId: classroom.org.id,
        organizationRole: "STUDENT",
      });
      const unitId = classroom.byUnitOrder.get(0)!.unit.id;
      const response = await invoke(classroom, unitId);
      expect(response.status).toBe(403);
    });

    it("allows the assigned teacher without enrollment", async () => {
      authAs({
        userId: classroom.teacher.id,
        organizationId: classroom.org.id,
        organizationRole: "TEACHER",
      });
      const unitId = classroom.byUnitOrder.get(0)!.unit.id;
      const response = await invoke(classroom, unitId);
      expect(response.status).toBe(200);
    });

    it("allows an org admin in the same org even without enrollment", async () => {
      const admin = await prisma.user.create({
        data: { email: `admin-${classroom.class.id}@test.example` },
      });
      authAs({
        userId: admin.id,
        organizationId: classroom.org.id,
        organizationRole: "ORG_ADMIN",
      });
      const unitId = classroom.byUnitOrder.get(0)!.unit.id;
      const response = await invoke(classroom, unitId);
      expect(response.status).toBe(200);
    });

    it("denies an org admin whose org does not own the class", async () => {
      const admin = await prisma.user.create({
        data: { email: `admin-${classroom.class.id}@test.example` },
      });
      authAs({
        userId: admin.id,
        organizationId: "other-org-id",
        organizationRole: "ORG_ADMIN",
      });
      const unitId = classroom.byUnitOrder.get(0)!.unit.id;
      const response = await invoke(classroom, unitId);
      expect(response.status).toBe(403);
    });
  });

  describe("lookup", () => {
    beforeEach(() => {
      authAs({
        userId: classroom.student.id,
        organizationId: classroom.org.id,
        organizationRole: "STUDENT",
      });
    });

    it("returns 404 when the class is inactive", async () => {
      await prisma.class.update({
        where: { id: classroom.class.id },
        data: { isActive: false },
      });
      const unitId = classroom.byUnitOrder.get(0)!.unit.id;
      const response = await invoke(classroom, unitId);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "Not found" });
    });

    it("returns 404 when the unit belongs to a different class", async () => {
      const otherClassroom = await seedClassroom({ unitCount: 1 });
      const foreignUnitId = otherClassroom.byUnitOrder.get(0)!.unit.id;

      const response = await invoke(classroom, foreignUnitId);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "Unit not found" });
    });
  });

  describe("response shape", () => {
    beforeEach(() => {
      authAs({
        userId: classroom.student.id,
        organizationId: classroom.org.id,
        organizationRole: "STUDENT",
      });
    });

    it("reports zero progress and null scores before the student does anything", async () => {
      const unitId = classroom.byUnitOrder.get(0)!.unit.id;
      const response = await invoke(classroom, unitId);
      expect(response.status).toBe(200);

      const body = await response.json();
      expect(body.id).toBe(unitId);
      expect(body.weeks).toHaveLength(2);
      for (const week of body.weeks) {
        expect(week.lessonCount).toBe(2);
        expect(week.lessonsCompleted).toBe(0);
        expect(week.hasQuiz).toBe(true);
        expect(week.hasTest).toBe(true);
        expect(week.quizScore).toBeNull();
        expect(week.testScore).toBeNull();
        expect(week.testPassed).toBeNull();
      }
    });

    it("reflects lesson completion and latest quiz/test scores", async () => {
      await completeAllLessonsInUnit(classroom, classroom.student.id, 0);

      const firstWeek = classroom.byUnitOrder.get(0)!.weeks[0];
      const firstWeekQuiz = classroom.quizzes.find(
        (q) => q.classWeekId === firstWeek.id,
      )!;
      const firstWeekTest = classroom.tests.find(
        (t) => t.classWeekId === firstWeek.id,
      )!;

      // Two quiz submissions — the *latest* should win.
      // (StudentQuizSubmission has no attempt number — "latest" is ordered by
      // submittedAt, so we stagger timestamps to guarantee ordering.)
      await prisma.studentQuizSubmission.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classQuizId: firstWeekQuiz.id,
          answers: [],
          score: 60,
          submittedAt: new Date(Date.now() - 60_000),
        },
      });
      await prisma.studentQuizSubmission.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classQuizId: firstWeekQuiz.id,
          answers: [],
          score: 85,
          submittedAt: new Date(),
        },
      });

      // Two test submissions — latest also wins, and `passed` flows through.
      // The route orders by `submittedAt` desc, so stagger timestamps to
      // keep the ordering deterministic (both `create` calls are fast enough
      // that `@default(now())` can land in the same millisecond on CI).
      await prisma.studentTestSubmission.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classTestId: firstWeekTest.id,
          answers: [],
          score: 50,
          passed: false,
          attemptNumber: 1,
          submittedAt: new Date(Date.now() - 60_000),
        },
      });
      await prisma.studentTestSubmission.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classTestId: firstWeekTest.id,
          answers: [],
          score: 90,
          passed: true,
          attemptNumber: 2,
          submittedAt: new Date(),
        },
      });

      const unitId = classroom.byUnitOrder.get(0)!.unit.id;
      const response = await invoke(classroom, unitId);
      expect(response.status).toBe(200);

      const body = await response.json();
      const week = body.weeks.find(
        (w: { id: string }) => w.id === firstWeek.id,
      )!;

      expect(week.lessonsCompleted).toBe(2);
      expect(week.quizScore).toBe(85);
      expect(week.testScore).toBe(90);
      expect(week.testPassed).toBe(true);

      // Progress + scores of other students must not leak into this user's view.
      const other = await prisma.user.create({
        data: { email: `other-${classroom.class.id}@test.example` },
      });
      await prisma.classEnrollment.create({
        data: { classId: classroom.class.id, studentId: other.id },
      });
      await prisma.studentQuizSubmission.create({
        data: {
          userId: other.id,
          classId: classroom.class.id,
          classQuizId: firstWeekQuiz.id,
          answers: [],
          score: 10,
        },
      });

      const responseAgain = await invoke(classroom, unitId);
      const bodyAgain = await responseAgain.json();
      const weekAgain = bodyAgain.weeks.find(
        (w: { id: string }) => w.id === firstWeek.id,
      )!;
      expect(weekAgain.quizScore).toBe(85); // unaffected
    });
  });
});
