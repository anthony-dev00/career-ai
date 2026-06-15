import { NextRequest, NextResponse } from "next/server";

import { scoreSubmission } from "@/lib/curriculum/scoring";
import { normalizeQuestionOptions } from "@/lib/curriculum/normalize-options";
import type { ScorableQuestion } from "@/lib/curriculum/types";
import { quizSubmitSchema } from "@/lib/curriculum/validation";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";
import { notifyTeacherQuizSubmitted } from "@/lib/notifications/service";
import { isQuizUnlocked } from "@/lib/curriculum/unlock";

/** POST: enrolled student submits a quiz; enforces unlock, validates answers, scores, persists, notifies teacher. */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ classId: string; id: string }> },
) {
  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, id: quizId } = await context.params;

    const enrolled = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { id: true, isActive: true },
    });

    if (!enrolled || !enrolled.isActive) {
      return NextResponse.json(
        { error: "Not a member of this class" },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = quizSubmitSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { answers } = parsed.data;

    const classQuiz = await prisma.classCurriculumQuiz.findFirst({
      where: {
        id: quizId,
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
        questions: {
          select: { id: true, options: true, explanation: true, order: true },
          orderBy: { order: "asc" },
        },
      },
    });

    if (!classQuiz) {
      return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
    }

    const quizUnlocked = await isQuizUnlocked(userId, classId, quizId);
    if (!quizUnlocked) {
      return NextResponse.json(
        {
          error:
            "Complete this week's lessons before submitting this quiz.",
        },
        { status: 403 },
      );
    }

    if (classQuiz.questions.length === 0) {
      logger.error(
        {
          tag: "[curriculum/classes/quizzes/submit][POST]",
          quizId: classQuiz.id,
        },
        "Quiz has no questions",
      );
      return NextResponse.json(
        { error: "Quiz data is invalid, please contact your teacher" },
        { status: 500 },
      );
    }

    const scorableQuestions: ScorableQuestion[] = [];
    for (const q of classQuiz.questions) {
      // Normalize handles both AI-generated `{ text, correct }` and
      // teacher-edited `{ id, text, isCorrect }` option formats.
      const normalizedOptions = normalizeQuestionOptions(q.options, q.id);

      if (normalizedOptions.length < 2) {
        logger.error(
          {
            tag: "[curriculum/classes/quizzes/submit][POST]",
            questionId: q.id,
          },
          "Question has fewer than 2 options",
        );
        return NextResponse.json(
          { error: "Quiz data is invalid, please contact your teacher" },
          { status: 500 },
        );
      }

      const correctCount = normalizedOptions.filter(
        (opt) => opt.isCorrect,
      ).length;
      if (correctCount !== 1) {
        logger.error(
          {
            tag: "[curriculum/classes/quizzes/submit][POST]",
            questionId: q.id,
            correctCount,
          },
          "Question must have exactly 1 correct option",
        );
        return NextResponse.json(
          { error: "Quiz data is invalid, please contact your teacher" },
          { status: 500 },
        );
      }
      scorableQuestions.push({
        id: q.id,
        options: normalizedOptions,
        explanation: q.explanation ?? null,
      });
    }

    const questionMap = new Map(
      scorableQuestions.map((q) => [q.id, new Set(q.options.map((o) => o.id))]),
    );

    const seenQuestionIds = new Set<string>();
    for (const answer of answers) {
      if (seenQuestionIds.has(answer.questionId)) {
        return NextResponse.json(
          { error: `Duplicate answer for question "${answer.questionId}"` },
          { status: 400 },
        );
      }
      seenQuestionIds.add(answer.questionId);

      const validOptionIds = questionMap.get(answer.questionId);
      if (!validOptionIds) {
        return NextResponse.json(
          { error: `Unknown question "${answer.questionId}"` },
          { status: 400 },
        );
      }
      if (!validOptionIds.has(answer.selectedOptionId)) {
        return NextResponse.json(
          {
            error: `Invalid option "${answer.selectedOptionId}" for question "${answer.questionId}"`,
          },
          { status: 400 },
        );
      }
    }

    if (seenQuestionIds.size !== scorableQuestions.length) {
      const missing = scorableQuestions
        .filter((q) => !seenQuestionIds.has(q.id))
        .map((q) => q.id);
      return NextResponse.json(
        {
          error: "Answers must be provided for every question",
          missingQuestionIds: missing,
        },
        { status: 400 },
      );
    }

    const scoringResult = scoreSubmission(scorableQuestions, answers);

    await prisma.studentQuizSubmission.create({
      data: {
        userId,
        classQuizId: quizId,
        classId,
        answers,
        score: scoringResult.percentage,
      },
    });

    const [clsMeta, studentUser, quizMeta] = await Promise.all([
      prisma.class.findUnique({
        where: { id: classId },
        select: { name: true, teacherId: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true },
      }),
      prisma.classCurriculumQuiz.findUnique({
        where: { id: quizId },
        select: { title: true },
      }),
    ]);

    if (clsMeta?.teacherId) {
      const studentLabel =
        studentUser?.name?.trim() ||
        studentUser?.email ||
        "A student";
      void notifyTeacherQuizSubmitted({
        teacherId: clsMeta.teacherId,
        classId,
        className: clsMeta.name,
        quizTitle: quizMeta?.title ?? "Quiz",
        studentLabel,
      });
    }

    return NextResponse.json(
      {
        data: {
          score: scoringResult.score,
          total: scoringResult.total,
          percentage: scoringResult.percentage,
          results: scoringResult.results,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to submit quiz.",
      logTag: "[curriculum/classes/quizzes/submit][POST]",
    });
  }
}
