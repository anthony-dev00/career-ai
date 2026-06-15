/**
 * Integration test for `POST /curriculum/classes/[classId]/tests/[id]/submit`.
 *
 * Replaces `apps/web/test/curriculum/unit/api/test-submit.test.ts`, which
 * mocked Prisma, `isStudentClassTestUnlocked`, AND the transaction itself,
 * so it could not verify:
 *   - the unlock gate (week lessons incomplete → 403),
 *   - the attempt-count gate under a real unique (userId, classTestId, attempt),
 *   - the actual scoring of real questions stored in Postgres.
 *
 * Still mocked:
 *   - `@/utils/auth` for user identity.
 *   - `@/lib/notifications/service` (fire-and-forget; we don't want to exercise
 *     the notification queue here).
 *   - `@/lib/server/api-errors` to avoid noisy logging.
 */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyTeacherTestSubmitted: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import { POST } from "@/app/api/curriculum/classes/[classId]/tests/[id]/submit/route";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { unlockOverride } from "@/lib/curriculum/unlock";

import {
  completeAllLessonsInUnit,
  seedClassroom,
  type SeededClassroom,
} from "../../helpers/seed-classroom";

const mockGetUser = vi.mocked(getUser);

function authAs(userId: string | null): void {
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({ user: { id: userId, email: `${userId}@test.example` } } as never)
      : null,
  });
}

function makeRequest(
  classId: string,
  testId: string,
  body: unknown,
): NextRequest {
  return new NextRequest(
    `http://localhost/api/curriculum/classes/${classId}/tests/${testId}/submit`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

async function invoke(
  classroom: SeededClassroom,
  testId: string,
  body: unknown,
) {
  return POST(makeRequest(classroom.class.id, testId, body), {
    params: Promise.resolve({ classId: classroom.class.id, id: testId }),
  });
}

/**
 * Look up the seeded questions for a test so we can build correct / wrong
 * answers without hard-coding opaque ids.
 */
async function getTestQuestions(testId: string) {
  return prisma.classCurriculumQuestion.findMany({
    where: { classTestId: testId },
    orderBy: { order: "asc" },
  });
}

/**
 * Build an answer array from the seeded questions, marking each as correct
 * or incorrect. seedClassroom creates every question with two options where
 * the first (`isCorrect: true`) is the correct one and the second is wrong.
 */
function buildAnswers(
  questions: Awaited<ReturnType<typeof getTestQuestions>>,
  correctness: boolean[],
): Array<{ questionId: string; selectedOptionId: string }> {
  return questions.map((q, idx) => {
    const options = q.options as Array<{ text: string; isCorrect: boolean }>;
    const correctIdx = options.findIndex((o) => o.isCorrect);
    const wrongIdx = correctIdx === 0 ? 1 : 0;
    const pickIdx = correctness[idx] ? correctIdx : wrongIdx;
    // `normalizeQuestionOptions` fabricates ids as `${questionId}-opt-${idx}`
    // when the raw JSON has none — seedClassroom seeds options without ids.
    return {
      questionId: q.id,
      selectedOptionId: `${q.id}-opt-${pickIdx}`,
    };
  });
}

describe("POST /curriculum/classes/[classId]/tests/[id]/submit (integration)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
      includeTests: true,
      includeQuizzes: false,
      questionsPerAssessment: 2,
    });
    authAs(classroom.student.id);
  });

  describe("gates", () => {
    beforeEach(() => {
      // Disable the pilot-wide unlock bypass so the real gate fires.
      unlockOverride.all = false;
    });

    afterEach(() => {
      unlockOverride.all = true;
    });

    it("returns 401 when unauthenticated", async () => {
      authAs(null);
      const test = classroom.tests[0];
      const response = await invoke(classroom, test.id, { answers: [] });
      expect(response.status).toBe(401);
    });

    it("returns 400 when the payload does not parse", async () => {
      const test = classroom.tests[0];
      const response = await invoke(classroom, test.id, { answers: [] });
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe("Invalid request");
    });

    it("returns 403 when the user is not enrolled", async () => {
      const outsider = await prisma.user.create({
        data: { email: `outsider-${classroom.class.id}@test.example` },
      });
      authAs(outsider.id);
      const test = classroom.tests[0];

      const questions = await getTestQuestions(test.id);
      const response = await invoke(classroom, test.id, {
        answers: buildAnswers(questions, [true, true]),
      });
      expect(response.status).toBe(403);
    });

    it("returns 404 when the test belongs to a different class", async () => {
      const otherClassroom = await seedClassroom({
        unitCount: 1,
        lessonsPerWeek: 1,
      });
      const foreignTest = otherClassroom.tests[0];
      const questions = await getTestQuestions(foreignTest.id);

      const response = await invoke(classroom, foreignTest.id, {
        answers: buildAnswers(questions, [true, true]),
      });
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "Test not found" });
    });

    it("returns 403 when the test's prerequisite lessons are not complete", async () => {
      const test = classroom.tests[0];
      const questions = await getTestQuestions(test.id);

      const response = await invoke(classroom, test.id, {
        answers: buildAnswers(questions, [true, true]),
      });
      expect(response.status).toBe(403);
      const body = await response.json();
      expect(body.error).toMatch(/complete this week/i);
    });
  });

  describe("validation", () => {
    beforeEach(async () => {
      await completeAllLessonsInUnit(classroom, classroom.student.id, 0);
    });

    it("returns 400 with details when a questionId is not in this test", async () => {
      const test = classroom.tests[0];
      const questions = await getTestQuestions(test.id);

      const mixed = [
        ...buildAnswers(questions, [true]).slice(0, 1),
        { questionId: "bogus-id", selectedOptionId: "opt-0" },
      ];

      const response = await invoke(classroom, test.id, { answers: mixed });
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.details.fieldErrors.answers).toContain(
        "Invalid question ID: bogus-id",
      );

      const submissions = await prisma.studentTestSubmission.findMany({
        where: { userId: classroom.student.id, classTestId: test.id },
      });
      expect(submissions).toHaveLength(0);
    });
  });

  describe("happy path", () => {
    beforeEach(async () => {
      await completeAllLessonsInUnit(classroom, classroom.student.id, 0);
    });

    it("persists a passing submission with percentage=100", async () => {
      const test = classroom.tests[0];
      const questions = await getTestQuestions(test.id);

      const response = await invoke(classroom, test.id, {
        answers: buildAnswers(questions, [true, true]),
      });
      expect(response.status).toBe(201);

      const body = await response.json();
      expect(body.data.percentage).toBe(100);
      expect(body.data.passed).toBe(true);
      expect(body.data.attemptNumber).toBe(1);
      expect(body.data.attemptsRemaining).toBe(0); // passed → no more attempts

      const persisted = await prisma.studentTestSubmission.findMany({
        where: { userId: classroom.student.id, classTestId: test.id },
      });
      expect(persisted).toHaveLength(1);
      expect(persisted[0]).toMatchObject({
        passed: true,
        score: 100,
        attemptNumber: 1,
        classId: classroom.class.id,
      });
    });

    it("persists a failing submission with the correct attemptsRemaining", async () => {
      const test = classroom.tests[0];
      const questions = await getTestQuestions(test.id);

      const response = await invoke(classroom, test.id, {
        answers: buildAnswers(questions, [true, false]),
      });
      expect(response.status).toBe(201);

      const body = await response.json();
      expect(body.data.percentage).toBe(50);
      expect(body.data.passed).toBe(false);
      expect(body.data.attemptNumber).toBe(1);
      // maxAttempts default is 3 in seedClassroom → 3 - 1 = 2 remaining
      expect(body.data.attemptsRemaining).toBe(2);
    });
  });

  describe("attempt limits", () => {
    beforeEach(async () => {
      await completeAllLessonsInUnit(classroom, classroom.student.id, 0);
    });

    it("returns 429 when the student has used all attempts", async () => {
      const test = classroom.tests[0];
      const questions = await getTestQuestions(test.id);

      // Pre-seed maxAttempts (default 3) failing attempts
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        await prisma.studentTestSubmission.create({
          data: {
            userId: classroom.student.id,
            classId: classroom.class.id,
            classTestId: test.id,
            answers: buildAnswers(questions, [false, false]),
            score: 0,
            passed: false,
            attemptNumber: attempt,
          },
        });
      }

      const response = await invoke(classroom, test.id, {
        answers: buildAnswers(questions, [true, true]),
      });
      expect(response.status).toBe(429);
      const body = await response.json();
      expect(body).toMatchObject({
        error: "Maximum attempts reached",
        attemptsTaken: 3,
        maxAttempts: 3,
      });
    });

    it("returns 409 when the student already has a passing submission", async () => {
      const test = classroom.tests[0];
      const questions = await getTestQuestions(test.id);

      await prisma.studentTestSubmission.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classTestId: test.id,
          answers: [],
          score: 100,
          passed: true,
          attemptNumber: 1,
        },
      });

      const response = await invoke(classroom, test.id, {
        answers: buildAnswers(questions, [true, true]),
      });
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "Test already passed" });

      const submissions = await prisma.studentTestSubmission.count({
        where: { userId: classroom.student.id, classTestId: test.id },
      });
      expect(submissions).toBe(1); // unchanged
    });
  });
});
