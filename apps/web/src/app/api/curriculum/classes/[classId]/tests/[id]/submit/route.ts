import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getUser } from "@/utils/auth";
import { notifyTeacherTestSubmitted } from "@/lib/notifications/service";
import { isPassing, scoreSubmission } from "@/lib/curriculum/scoring";
import { normalizeQuestionOptions } from "@/lib/curriculum/normalize-options";
import type { ScorableQuestion } from "@/lib/curriculum/types";
import { prisma, Prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { testSubmitSchema } from "@/lib/curriculum/validation";
import { isStudentClassTestUnlocked } from "@/lib/curriculum/unlock";

/** POST: enrolled student submits a test; enforces unlock, attempt limits, scores, persists in a transaction, notifies teacher. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ classId: string; id: string }> }) {
  const { userId } = await getUser();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { classId, id: testId } = await params;

  const body = await request.json().catch(() => null);
  const parsed = testSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { answers } = parsed.data;

  try {
    const enrolled = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { id: true, isActive: true },
    });

    if (!enrolled || !enrolled.isActive) {
      return NextResponse.json({ error: "Not a member of this class" }, { status: 403 });
    }

    const classTest = await prisma.classCurriculumTest.findFirst({
      where: {
        id: testId,
        classWeek: {
          classUnit: {
            classCurriculum: {
              classId,
            },
          },
        },
      },
      select: {
        id: true,
        title: true,
        maxAttempts: true,
        passingScore: true,
      },
    });
    if (!classTest) {
      return NextResponse.json({ error: "Test not found" }, { status: 404 });
    }

    const testUnlocked = await isStudentClassTestUnlocked(
      userId,
      classId,
      testId,
    );
    if (!testUnlocked) {
      return NextResponse.json(
        {
          error:
            "Complete this week's lessons and quiz before submitting this test.",
        },
        { status: 403 },
      );
    }

    const [existingPass, attemptCount] = await Promise.all([
      prisma.studentTestSubmission.findFirst({
        where: { userId, classTestId: testId, passed: true },
        select: { id: true },
      }),
      prisma.studentTestSubmission.count({
        where: { userId, classTestId: testId },
      }),
    ]);

    if (existingPass) {
      return NextResponse.json({ error: "Test already passed" }, { status: 409 });
    }

    if (attemptCount >= classTest.maxAttempts) {
      return NextResponse.json(
        {
          error: "Maximum attempts reached",
          attemptsTaken: attemptCount,
          maxAttempts: classTest.maxAttempts,
        },
        { status: 429 },
      );
    }

    const questions = await prisma.classCurriculumQuestion.findMany({
      where: { classTestId: testId },
      select: {
        id: true,
        explanation: true,
        options: true,
      },
      orderBy: { order: "asc" },
    });

    const validQuestionIds = new Set(questions.map((q) => q.id));
    const invalidIds = [
      ...new Set(answers.map((a) => a.questionId).filter((id) => !validQuestionIds.has(id))),
    ];

    if (invalidIds.length > 0) {
      const zodError = new z.ZodError(
        invalidIds.map((id) => ({
          code: z.ZodIssueCode.custom,
          path: ["answers"],
          message: `Invalid question ID: ${id}`,
        })),
      );
      return NextResponse.json(
        { error: "Invalid request", details: zodError.flatten() },
        { status: 400 },
      );
    }

    const deduped = new Map<string, (typeof answers)[number]>();
    for (const a of answers) {
      deduped.set(a.questionId, a);
    }
    const normalizedAnswers = [...deduped.values()];

    const scorableQuestions: ScorableQuestion[] = questions.map((q) => ({
      id: q.id,
      options: normalizeQuestionOptions(q.options, q.id),
      explanation: q.explanation,
    }));
    const scoringResult = scoreSubmission(scorableQuestions, normalizedAnswers);
    const passed = isPassing(scoringResult.percentage, classTest.passingScore);

    const submission = await prisma.$transaction(
      async (tx) => {
        const existingPass = await tx.studentTestSubmission.findFirst({
          where: { userId, classTestId: testId, passed: true },
          select: { id: true },
        });
        if (existingPass) {
          return { error: "Test already passed" as const };
        }

        const attemptCount = await tx.studentTestSubmission.count({
          where: { userId, classTestId: testId },
        });
        if (attemptCount >= classTest.maxAttempts) {
          return { error: "Maximum attempts reached" as const, attemptCount };
        }

        const attemptNumber = attemptCount + 1;

        await tx.studentTestSubmission.create({
          data: {
            userId,
            classTestId: testId,
            classId,
            answers: normalizedAnswers,
            score: scoringResult.percentage,
            passed,
            attemptNumber,
          },
        });

        return { attemptNumber };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if ("error" in submission) {
      if (submission.error === "Test already passed") {
        return NextResponse.json({ error: submission.error }, { status: 409 });
      }
      return NextResponse.json(
        {
          error: submission.error,
          attemptsTaken: submission.attemptCount,
          maxAttempts: classTest.maxAttempts,
        },
        { status: 429 },
      );
    }

    const attemptsRemaining = passed ? 0 : Math.max(0, classTest.maxAttempts - submission.attemptNumber);

    const [clsMeta, studentUser] = await Promise.all([
      prisma.class.findUnique({
        where: { id: classId },
        select: { name: true, teacherId: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true },
      }),
    ]);

    if (clsMeta?.teacherId) {
      const studentLabel =
        studentUser?.name?.trim() ||
        studentUser?.email ||
        "A student";
      void notifyTeacherTestSubmitted({
        teacherId: clsMeta.teacherId,
        classId,
        className: clsMeta.name,
        testTitle: classTest.title,
        studentLabel,
      });
    }

    return NextResponse.json(
      {
        data: {
          score: scoringResult.score,
          total: scoringResult.total,
          percentage: scoringResult.percentage,
          passed,
          attemptNumber: submission.attemptNumber,
          attemptsRemaining,
          results: scoringResult.results,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002" || error.code === "P2034") {
        return NextResponse.json(
          { error: "Concurrent submission detected, please try again" },
          { status: 409 },
        );
      }
    }
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to submit test.",
      logTag: "[curriculum/classes/tests/submit][POST]",
    });
  }
}
