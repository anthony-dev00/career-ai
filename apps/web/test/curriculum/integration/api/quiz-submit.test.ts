/**
 * Integration test for `POST /curriculum/classes/[classId]/quizzes/[id]/submit`.
 *
 * Replaces `apps/web/test/curriculum/unit/api/quiz-submit.test.ts`, which
 * mocked Prisma, getUser, `isQuizUnlocked`, and the notification service.
 * The legacy test caught logic bugs in the handler but could not detect:
 *   - drift between the query shape and the real schema,
 *   - real foreign-key / uniqueness constraints,
 *   - whether the unlock gate (unit unlocked + week lessons completed)
 *     fires end-to-end against a live database.
 *
 * This test drives the route against Postgres through `seedClassroom` and
 * exercises the auth/enrollment, unlock gate, body validation, option-ID
 * integrity checks, persistence, and scoring logic. Teacher notifications
 * are a fire-and-forget side effect; we mock that boundary only.
 */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyTeacherQuizSubmitted: vi.fn().mockResolvedValue(undefined),
}));

import { POST } from "@/app/api/curriculum/classes/[classId]/quizzes/[id]/submit/route";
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
      ? ({
          user: { id: userId, email: `${userId}@test.example` },
        } as never)
      : null,
  });
}

function makeRequest(body: unknown): NextRequest {
  return new NextRequest(
    "http://localhost/api/curriculum/classes/x/quizzes/y/submit",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
  );
}

async function invoke(
  classroom: SeededClassroom,
  quizId: string,
  body: unknown,
) {
  return POST(makeRequest(body), {
    params: Promise.resolve({ classId: classroom.class.id, id: quizId }),
  });
}

async function loadQuestionIds(classQuizId: string) {
  return prisma.classCurriculumQuestion.findMany({
    where: { classQuizId },
    select: { id: true },
    orderBy: { order: "asc" },
  });
}

function correctAnswers(questions: { id: string }[]) {
  // seedClassroom's raw options have no explicit `id`, so
  // normalizeQuestionOptions generates `${questionId}-opt-${idx}`.
  // idx 0 is the "Correct" option.
  return questions.map((q) => ({
    questionId: q.id,
    selectedOptionId: `${q.id}-opt-0`,
  }));
}

function failingAnswers(questions: { id: string }[]) {
  return questions.map((q) => ({
    questionId: q.id,
    selectedOptionId: `${q.id}-opt-1`,
  }));
}

describe("POST /curriculum/classes/[classId]/quizzes/[id]/submit (integration)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
      includeQuizzes: true,
      includeTests: false,
      questionsPerAssessment: 2,
    });
  });

  describe("access control", () => {
    it("returns 401 when unauthenticated", async () => {
      authAs(null);
      const quiz = classroom.quizzes[0];
      const res = await invoke(classroom, quiz.id, {
        answers: [{ questionId: "q1", selectedOptionId: "opt-1" }],
      });
      expect(res.status).toBe(401);
    });

    it("returns 403 when the user is not enrolled", async () => {
      const outsider = await prisma.user.create({
        data: { email: `outsider-${classroom.class.id}@test.example` },
      });
      authAs(outsider.id);
      const quiz = classroom.quizzes[0];
      const res = await invoke(classroom, quiz.id, {
        answers: [{ questionId: "q1", selectedOptionId: "opt-1" }],
      });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "Not a member of this class" });
    });

    it("returns 403 when enrollment is inactive", async () => {
      await prisma.classEnrollment.update({
        where: {
          classId_studentId: {
            classId: classroom.class.id,
            studentId: classroom.student.id,
          },
        },
        data: { isActive: false },
      });
      authAs(classroom.student.id);
      const quiz = classroom.quizzes[0];
      const res = await invoke(classroom, quiz.id, {
        answers: [{ questionId: "q1", selectedOptionId: "opt-1" }],
      });
      expect(res.status).toBe(403);
    });
  });

  describe("validation", () => {
    beforeEach(() => {
      authAs(classroom.student.id);
    });

    it("returns 400 on invalid JSON", async () => {
      const quiz = classroom.quizzes[0];
      const res = await invoke(classroom, quiz.id, "not-json{{{");
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual(
        expect.objectContaining({ error: "Invalid request body" }),
      );
    });

    it("returns 400 when answers array is empty", async () => {
      const quiz = classroom.quizzes[0];
      const res = await invoke(classroom, quiz.id, { answers: [] });
      expect(res.status).toBe(400);
    });

    it("returns 404 when the quiz belongs to another class", async () => {
      const otherClassroom = await seedClassroom({
        unitCount: 1,
        weeksPerUnit: 1,
        lessonsPerWeek: 1,
        includeQuizzes: true,
        includeTests: false,
        questionsPerAssessment: 1,
      });
      const foreignQuizId = otherClassroom.quizzes[0].id;
      const res = await invoke(classroom, foreignQuizId, {
        answers: [{ questionId: "q1", selectedOptionId: "opt-1" }],
      });
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Quiz not found" });
    });
  });

  describe("unlock gate", () => {
    beforeEach(() => {
      // Disable the pilot-wide unlock bypass so the real gate fires.
      unlockOverride.all = false;
      authAs(classroom.student.id);
    });

    afterEach(() => {
      unlockOverride.all = true;
    });

    it("returns 403 when the week's lessons are not all completed", async () => {
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);
      const res = await invoke(classroom, quiz.id, {
        answers: correctAnswers(questions),
      });
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error).toMatch(/Complete this week's lessons/);
    });

    it("allows submission once all week lessons are completed", async () => {
      await completeAllLessonsInUnit(classroom, classroom.student.id, 0);
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);
      const res = await invoke(classroom, quiz.id, {
        answers: correctAnswers(questions),
      });
      expect(res.status).toBe(201);
    });
  });

  describe("answer integrity", () => {
    beforeEach(async () => {
      authAs(classroom.student.id);
      await completeAllLessonsInUnit(classroom, classroom.student.id, 0);
    });

    it("returns 400 when an answer references an unknown questionId", async () => {
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);
      const answers = correctAnswers(questions);
      answers[0].questionId = "does-not-exist";

      const res = await invoke(classroom, quiz.id, { answers });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/Unknown question/);
    });

    it("returns 400 when an answer references an invalid optionId", async () => {
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);
      const answers = correctAnswers(questions);
      answers[0].selectedOptionId = "invalid-option";

      const res = await invoke(classroom, quiz.id, { answers });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/Invalid option/);
    });

    it("returns 400 when answers are incomplete and lists missing IDs", async () => {
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);
      const answers = correctAnswers(questions).slice(0, 1);

      const res = await invoke(classroom, quiz.id, { answers });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/every question/);
      expect(body.missingQuestionIds).toEqual([questions[1].id]);
    });

    it("returns 400 on duplicate answers for the same question", async () => {
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);
      const first = correctAnswers(questions)[0];
      const res = await invoke(classroom, quiz.id, {
        answers: [first, { ...first }],
      });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/Duplicate answer/);
    });

    it("does not persist a submission when answers fail validation", async () => {
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);
      const answers = correctAnswers(questions).slice(0, 1);

      await invoke(classroom, quiz.id, { answers });

      const count = await prisma.studentQuizSubmission.count({
        where: { userId: classroom.student.id, classQuizId: quiz.id },
      });
      expect(count).toBe(0);
    });
  });

  describe("scoring and persistence", () => {
    beforeEach(async () => {
      authAs(classroom.student.id);
      await completeAllLessonsInUnit(classroom, classroom.student.id, 0);
    });

    it("persists a 100% submission for fully correct answers", async () => {
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);
      const res = await invoke(classroom, quiz.id, {
        answers: correctAnswers(questions),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.percentage).toBe(100);

      const stored = await prisma.studentQuizSubmission.findFirst({
        where: { userId: classroom.student.id, classQuizId: quiz.id },
      });
      expect(stored?.score).toBe(100);
    });

    it("persists a 0% submission for fully wrong answers", async () => {
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);
      const res = await invoke(classroom, quiz.id, {
        answers: failingAnswers(questions),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.percentage).toBe(0);

      const stored = await prisma.studentQuizSubmission.findFirst({
        where: { userId: classroom.student.id, classQuizId: quiz.id },
      });
      expect(stored?.score).toBe(0);
    });

    it("allows multiple attempts (no server-side cap)", async () => {
      const quiz = classroom.quizzes[0];
      const questions = await loadQuestionIds(quiz.id);

      await invoke(classroom, quiz.id, {
        answers: correctAnswers(questions),
      });
      const second = await invoke(classroom, quiz.id, {
        answers: failingAnswers(questions),
      });
      expect(second.status).toBe(201);

      const count = await prisma.studentQuizSubmission.count({
        where: { userId: classroom.student.id, classQuizId: quiz.id },
      });
      expect(count).toBe(2);
    });
  });
});
