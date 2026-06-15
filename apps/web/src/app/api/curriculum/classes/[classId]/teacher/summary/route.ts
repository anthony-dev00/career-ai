import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@thorneai/db";

import type { ClassWidgetSummary } from "@/lib/curriculum/types";
import { requireTeacherClassAccess } from "@/lib/curriculum/teacher-class-access";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string }> };

const roundToTwo = (value: number) => Math.round(value * 100) / 100;

/**
 * Compute the average of a list of numbers rounded to two decimal places.
 *
 * @param nums - The numbers to average
 * @returns The arithmetic mean of `nums` rounded to two decimals, or `null` if `nums` is empty
 */
function safeAverage(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return roundToTwo(nums.reduce((a, b) => a + b, 0) / nums.length);
}

/**
 * Produce a class widget summary for a teacher-scoped class containing completion, score, and participation metrics.
 *
 * @param req - Incoming Next.js request (reads optional `threshold` query param to set attention threshold)
 * @param params - Promise resolving to an object with `classId` identifying the target class
 * @returns On success, a JSON payload matching `ClassWidgetSummary` with total students, averages (completion, quiz, test, tool), participation percentages, `studentsNeedingAttentionCount`, `attentionThresholdPercent`, and `units`. Returns a 404 JSON error if no active curriculum exists for the class, the authorization response from `requireTeacherClassAccess` on access denial, or an API error response with a fallback message on unexpected failures.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const auth = await requireTeacherClassAccess(
      userId,
      session?.user?.organizationId,
      (await params).classId,
    );
    if (!auth.ok) return auth.response;

    const { classId } = auth.data;

    const thresholdRaw = req.nextUrl.searchParams.get("threshold");
    const attentionThresholdPercent =
      thresholdRaw !== null ? Math.max(0, Math.min(100, Number(thresholdRaw))) : 70;

    // Fetch curriculum structure for unit list and total lesson count
    const classCurriculum = await prisma.classCurriculum.findUnique({
      where: { classId },
      select: {
        isActive: true,
        units: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            weeks: {
              select: {
                lessons: { select: { id: true } },
                quiz: { select: { id: true } },
                test: { select: { id: true } },
              },
            },
          },
        },
      },
    });

    if (!classCurriculum?.isActive) {
      return NextResponse.json(
        { error: "No active curriculum for this class" },
        { status: 404 },
      );
    }

    const units = classCurriculum.units.map((u) => ({ id: u.id, name: u.name }));
    const allLessonIds = classCurriculum.units.flatMap((u) =>
      u.weeks.flatMap((w) => w.lessons.map((l) => l.id)),
    );
    const allQuizIds = classCurriculum.units.flatMap((u) =>
      u.weeks.map((w) => w.quiz?.id).filter((id): id is string => Boolean(id)),
    );
    const allTestIds = classCurriculum.units.flatMap((u) =>
      u.weeks.map((w) => w.test?.id).filter((id): id is string => Boolean(id)),
    );
    const totalLessons = allLessonIds.length;

    // Fetch enrolled students
    const enrollments = await prisma.classEnrollment.findMany({
      where: { classId, isActive: true },
      select: { studentId: true },
    });

    const totalStudents = enrollments.length;

    if (totalStudents === 0) {
      const summary: ClassWidgetSummary = {
        totalStudents: 0,
        avgCompletionPercent: null,
        avgQuizScore: null,
        avgTestScore: null,
        avgToolScore: null,
        journalParticipationPercent: null,
        planParticipationPercent: null,
        studentsNeedingAttentionCount: 0,
        attentionThresholdPercent,
        units,
      };
      return NextResponse.json(summary, { status: 200 });
    }

    const studentIds = enrollments.map((e) => e.studentId);

    const [
      lessonProgressGroups,
      quizGroups,
      testGroups,
      journalGroups,
      planGroups,
      toolSessions,
    ] = await Promise.all([
      // Per-student completed lesson count
      totalLessons > 0
        ? prisma.studentLessonProgress.groupBy({
            by: ["userId"],
            where: {
              classId,
              userId: { in: studentIds },
              classLessonId: { in: allLessonIds },
              status: "COMPLETED",
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      // Per-student quiz average
      allQuizIds.length > 0
        ? prisma.studentQuizSubmission.groupBy({
            by: ["userId"],
            where: {
              classId,
              userId: { in: studentIds },
              classQuizId: { in: allQuizIds },
            },
            _avg: { score: true },
          })
        : Promise.resolve([]),
      // Per-student test average
      allTestIds.length > 0
        ? prisma.studentTestSubmission.groupBy({
            by: ["userId"],
            where: {
              classId,
              userId: { in: studentIds },
              classTestId: { in: allTestIds },
            },
            _avg: { score: true },
          })
        : Promise.resolve([]),
      // Students with at least one journal
      prisma.studentLessonWorkspace.groupBy({
        by: ["studentId"],
        where: {
          studentId: { in: studentIds },
          journalContent: { not: Prisma.AnyNull },
          lessonProgress: { classId },
        },
        _count: { _all: true },
      }),
      // Students with at least one plan
      prisma.studentLessonWorkspace.groupBy({
        by: ["studentId"],
        where: {
          studentId: { in: studentIds },
          goalPlanData: { not: Prisma.AnyNull },
          lessonProgress: { classId },
        },
        _count: { _all: true },
      }),
      // Tool sessions for avg score
      prisma.lessonToolSession.findMany({
        where: {
          lessonProgress: {
            classId,
            userId: { in: studentIds },
          },
          status: "COMPLETED",
          score: { not: null },
        },
        select: { score: true },
      }),
    ]);

    // Per-student completion percent
    const completionByUser = new Map<string, number>(
      lessonProgressGroups.map((g) => [g.userId, g._count._all]),
    );
    const completionPercents = studentIds.map((sid) => {
      const done = completionByUser.get(sid) ?? 0;
      return totalLessons > 0 ? Math.round((done / totalLessons) * 100) : 0;
    });

    const studentsNeedingAttentionCount = completionPercents.filter(
      (pct) => pct < attentionThresholdPercent,
    ).length;

    const avgCompletionPercent = safeAverage(completionPercents);

    // Quiz average across all students
    const quizScores = quizGroups
      .map((g) => g._avg.score)
      .filter((s): s is number => s !== null);
    const avgQuizScore = safeAverage(quizScores);

    // Test average across all students
    const testScores = testGroups
      .map((g) => g._avg.score)
      .filter((s): s is number => s !== null);
    const avgTestScore = safeAverage(testScores);

    // Tool score average
    const toolScores = toolSessions
      .map((s) => s.score)
      .filter((s): s is number => s !== null);
    const avgToolScore = safeAverage(toolScores);

    // Journal and plan participation (distinct students)
    const journalStudentCount = journalGroups.length;
    const planStudentCount = planGroups.length;
    const journalParticipationPercent =
      totalStudents > 0
        ? roundToTwo((journalStudentCount / totalStudents) * 100)
        : null;
    const planParticipationPercent =
      totalStudents > 0
        ? roundToTwo((planStudentCount / totalStudents) * 100)
        : null;

    const summary: ClassWidgetSummary = {
      totalStudents,
      avgCompletionPercent,
      avgQuizScore,
      avgTestScore,
      avgToolScore,
      journalParticipationPercent,
      planParticipationPercent,
      studentsNeedingAttentionCount,
      attentionThresholdPercent,
      units,
    };

    return NextResponse.json(summary, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to fetch class widget summary.",
      logTag: "[curriculum/classes/teacher/summary][GET]",
    });
  }
}
