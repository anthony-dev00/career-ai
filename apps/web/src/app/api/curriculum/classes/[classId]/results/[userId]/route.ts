import { NextRequest, NextResponse } from "next/server";

import type {
  ResultsAggregation,
  UnitResults,
  QuizResultSummary,
  TestResultSummary,
} from "@/lib/curriculum/types";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

type Params = { params: Promise<{ classId: string; userId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId: currentUserId, session } = await getUser();

    if (!currentUserId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, userId: targetUserId } = await params;

    if (targetUserId === currentUserId) {
      const enrollment = await prisma.classEnrollment.findUnique({
        where: { classId_studentId: { classId, studentId: currentUserId } },
        select: { isActive: true },
      });

      if (!enrollment || !enrollment.isActive) {
        return NextResponse.json(
          { error: "Not a member of this class" },
          { status: 403 },
        );
      }
    } else {
      const organizationId = session?.user?.organizationId;

      const auth = await validateClassAccess(currentUserId, organizationId);
      if (!auth.authorized) {
        return auth.response;
      }

      const targetClass = await prisma.class.findUnique({
        where: { id: classId },
        select: { organizationId: true, teacherId: true, isActive: true },
      });

      if (
        !targetClass ||
        targetClass.organizationId !== organizationId ||
        !targetClass.isActive
      ) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      if (auth.role === "TEACHER" && targetClass.teacherId !== currentUserId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const targetEnrollment = await prisma.classEnrollment.findUnique({
        where: {
          classId_studentId: { classId, studentId: targetUserId },
        },
        select: { isActive: true },
      });

      if (!targetEnrollment || !targetEnrollment.isActive) {
        return NextResponse.json(
          { error: "Student not enrolled in this class" },
          { status: 404 },
        );
      }
    }

    const curriculum = await prisma.classCurriculum.findUnique({
      where: { classId },
      select: {
        isActive: true,
        units: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            order: true,
            weeks: {
              orderBy: { order: "asc" },
              select: {
                weekNumber: true,
                lessons: {
                  select: {
                    id: true,
                    progress: {
                      where: { userId: targetUserId },
                      select: { status: true },
                    },
                  },
                },
                quiz: {
                  select: {
                    id: true,
                    title: true,
                    submissions: {
                      where: { userId: targetUserId },
                      orderBy: { score: "desc" },
                      select: { score: true },
                    },
                  },
                },
                test: {
                  select: {
                    id: true,
                    title: true,
                    maxAttempts: true,
                    submissions: {
                      where: { userId: targetUserId },
                      orderBy: { score: "desc" },
                      select: { score: true, passed: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!curriculum || !curriculum.isActive) {
      return NextResponse.json(
        { error: "No active curriculum found for this class" },
        { status: 404 },
      );
    }

    let totalLessons = 0;
    let totalCompleted = 0;
    const allQuizBestScores: number[] = [];
    const allTestBestScores: number[] = [];

    const units: UnitResults[] = curriculum.units.map((unit) => {
      let unitLessonsTotal = 0;
      let unitLessonsCompleted = 0;
      const quizzes: QuizResultSummary[] = [];
      let test: TestResultSummary | null = null;

      for (const week of unit.weeks) {
        unitLessonsTotal += week.lessons.length;
        unitLessonsCompleted += week.lessons.filter(
          (l) => l.progress[0]?.status === "COMPLETED",
        ).length;

        if (week.quiz) {
          const attempts = week.quiz.submissions.length;
          const bestScore = attempts > 0 ? week.quiz.submissions[0].score : null;

          quizzes.push({
            quizId: week.quiz.id,
            quizTitle: week.quiz.title,
            weekNumber: week.weekNumber,
            bestScore,
            attempts,
          });

          if (bestScore !== null) {
            allQuizBestScores.push(bestScore);
          }
        }

        if (week.test) {
          const attempts = week.test.submissions.length;
          const bestScore =
            attempts > 0 ? week.test.submissions[0].score : null;
          const passed = week.test.submissions.some((s) => s.passed);

          test = {
            testId: week.test.id,
            testTitle: week.test.title,
            bestScore,
            passed,
            attempts,
            maxAttempts: week.test.maxAttempts,
          };

          if (bestScore !== null) {
            allTestBestScores.push(bestScore);
          }
        }
      }

      totalLessons += unitLessonsTotal;
      totalCompleted += unitLessonsCompleted;

      const unitQuizScores = quizzes
        .filter((q) => q.bestScore !== null)
        .map((q) => q.bestScore!);

      const quizAverageScore =
        unitQuizScores.length > 0
          ? Math.round(
              (unitQuizScores.reduce((sum, s) => sum + s, 0) /
                unitQuizScores.length) *
                100,
            ) / 100
          : null;

      return {
        unitId: unit.id,
        unitName: unit.name,
        order: unit.order,
        lessonsTotal: unitLessonsTotal,
        lessonsCompleted: unitLessonsCompleted,
        lessonCompletionPercent:
          unitLessonsTotal > 0
            ? Math.round((unitLessonsCompleted / unitLessonsTotal) * 100)
            : 0,
        quizzes,
        quizAverageScore,
        test,
      };
    });

    const overallLessonPercent =
      totalLessons > 0
        ? Math.round((totalCompleted / totalLessons) * 100)
        : 0;

    const overallQuizAverage =
      allQuizBestScores.length > 0
        ? Math.round(
            (allQuizBestScores.reduce((sum, s) => sum + s, 0) /
              allQuizBestScores.length) *
              100,
          ) / 100
        : null;

    const overallTestAverage =
      allTestBestScores.length > 0
        ? Math.round(
            (allTestBestScores.reduce((sum, s) => sum + s, 0) /
              allTestBestScores.length) *
              100,
          ) / 100
        : null;

    const data: ResultsAggregation = {
      userId: targetUserId,
      classId,
      overallLessonPercent,
      overallQuizAverage,
      overallTestAverage,
      units,
    };

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to fetch student results.",
      logTag: "[curriculum/classes/results][GET]",
    });
  }
}
