import { NextRequest, NextResponse } from "next/server";
import { OrganizationMemberStatus, Prisma } from "@thorneai/db";

import type { TeacherStudentProgress } from "@/lib/curriculum/types";
import { getCurrentUnitNameFromGates } from "@/lib/curriculum/progression";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

type Params = { params: Promise<{ classId: string }> };

type CurriculumUnitRecord = {
  id: string;
  name: string;
  weeks: Array<{
    lessons: Array<{ id: string }>;
    quiz: { id: string } | null;
    test: { id: string } | null;
  }>;
};

type TestSummary = {
  score: number;
  passed: boolean;
};

const roundToTwo = (value: number) => Math.round(value * 100) / 100;

const averageScores = (scores: number[]) => {
  if (scores.length === 0) {
    return null;
  }

  return roundToTwo(scores.reduce((sum, score) => sum + score, 0) / scores.length);
};

const buildCompletedLessonsByUser = (
  progressRecords: Array<{ userId: string; classLessonId: string }>,
) => {
  const completedLessonsByUser = new Map<string, Set<string>>();

  for (const record of progressRecords) {
    const completedLessons = completedLessonsByUser.get(record.userId) ?? new Set<string>();
    completedLessons.add(record.classLessonId);
    completedLessonsByUser.set(record.userId, completedLessons);
  }

  return completedLessonsByUser;
};

const buildBestQuizScoresByUser = (
  quizSubmissions: Array<{ userId: string; classQuizId: string; score: number }>,
) => {
  const bestQuizScoresByUser = new Map<string, Map<string, number>>();

  for (const submission of quizSubmissions) {
    const userScores = bestQuizScoresByUser.get(submission.userId) ?? new Map<string, number>();
    const bestScore = userScores.get(submission.classQuizId);

    if (bestScore === undefined || submission.score > bestScore) {
      userScores.set(submission.classQuizId, submission.score);
    }

    bestQuizScoresByUser.set(submission.userId, userScores);
  }

  return bestQuizScoresByUser;
};

const buildBestTestSummariesByUser = (
  testSubmissions: Array<{
    userId: string;
    classTestId: string;
    score: number;
    passed: boolean;
  }>,
) => {
  const bestTestSummariesByUser = new Map<string, Map<string, TestSummary>>();

  for (const submission of testSubmissions) {
    const userSummaries =
      bestTestSummariesByUser.get(submission.userId) ?? new Map<string, TestSummary>();
    const current = userSummaries.get(submission.classTestId);

    if (!current || submission.score > current.score) {
      userSummaries.set(submission.classTestId, {
        score: submission.score,
        passed: (current?.passed ?? false) || submission.passed,
      });
    } else if (submission.passed && !current.passed) {
      userSummaries.set(submission.classTestId, {
        score: current.score,
        passed: true,
      });
    }

    bestTestSummariesByUser.set(submission.userId, userSummaries);
  }

  return bestTestSummariesByUser;
};

const buildJournalCountsByUser = (
  rows: Array<{ studentId: string; _count: { _all: number } }>,
): Map<string, number> => {
  const m = new Map<string, number>();
  for (const r of rows) {
    m.set(r.studentId, r._count._all);
  }
  return m;
};

const buildPlanCountsByUser = (
  rows: Array<{ studentId: string; _count: { _all: number } }>,
): Map<string, number> => {
  const m = new Map<string, number>();
  for (const r of rows) {
    m.set(r.studentId, r._count._all);
  }
  return m;
};

const buildToolStatsByUser = (
  sessions: Array<{
    score: number | null;
    status: string;
    lessonProgress: { userId: string };
  }>,
): Map<string, { avgScore: number | null; completionCount: number }> => {
  const grouped = new Map<string, { scores: number[]; completionCount: number }>();

  for (const s of sessions) {
    const uid = s.lessonProgress.userId;
    const entry = grouped.get(uid) ?? { scores: [], completionCount: 0 };
    if (s.status === "COMPLETED") {
      entry.completionCount += 1;
      if (s.score !== null) {
        entry.scores.push(s.score);
      }
    }
    grouped.set(uid, entry);
  }

  const result = new Map<string, { avgScore: number | null; completionCount: number }>();
  grouped.forEach((entry, uid) => {
    result.set(uid, {
      avgScore:
        entry.scores.length > 0
          ? roundToTwo(entry.scores.reduce((a, b) => a + b, 0) / entry.scores.length)
          : null,
      completionCount: entry.completionCount,
    });
  });

  return result;
};

const buildPeerReviewCountsByUser = (
  reviews: Array<{ reviewerId: string; revieweeId: string }>,
  studentIds: string[],
): Map<string, { given: number; received: number }> => {
  const studentSet = new Set(studentIds);
  const m = new Map<string, { given: number; received: number }>();

  for (const r of reviews) {
    if (studentSet.has(r.reviewerId)) {
      const entry = m.get(r.reviewerId) ?? { given: 0, received: 0 };
      entry.given += 1;
      m.set(r.reviewerId, entry);
    }
    if (studentSet.has(r.revieweeId)) {
      const entry = m.get(r.revieweeId) ?? { given: 0, received: 0 };
      entry.received += 1;
      m.set(r.revieweeId, entry);
    }
  }

  return m;
};

type PrecomputedUnit = {
  id: string;
  name: string;
  lessonIds: string[];
  quizIds: string[];
  testIds: string[];
};

const precomputeUnitMeta = (units: CurriculumUnitRecord[]): PrecomputedUnit[] =>
  units.map((unit) => ({
    id: unit.id,
    name: unit.name,
    lessonIds: unit.weeks.flatMap((week) => week.lessons.map((lesson) => lesson.id)),
    quizIds: unit.weeks
      .map((week) => week.quiz?.id)
      .filter((quizId): quizId is string => Boolean(quizId)),
    testIds: unit.weeks
      .map((week) => week.test?.id)
      .filter((testId): testId is string => Boolean(testId)),
  }));

const buildIdToUnitIndexMap = (
  unitMeta: PrecomputedUnit[],
  key: "lessonIds" | "testIds",
) => {
  const map = new Map<string, number>();

  unitMeta.forEach((unit, unitIndex) => {
    unit[key].forEach((id) => {
      map.set(id, unitIndex);
    });
  });

  return map;
};

const toBestQuizScoreRows = (
  groups: Array<{
    userId: string;
    classQuizId: string;
    _max: { score: number | null };
  }>,
) =>
  groups
    .map((group) => ({
      userId: group.userId,
      classQuizId: group.classQuizId,
      score: group._max.score,
    }))
    .filter(
      (
        group,
      ): group is {
        userId: string;
        classQuizId: string;
        score: number;
      } => group.score !== null,
    );

const toBestTestSummaryRows = (
  scoreGroups: Array<{
    userId: string;
    classTestId: string;
    _max: { score: number | null };
  }>,
  passedGroups: Array<{
    userId: string;
    classTestId: string;
    _count: { _all: number };
  }>,
) => {
  const passedKeys = new Set(
    passedGroups.map((group) => `${group.userId}:${group.classTestId}`),
  );

  return scoreGroups
    .map((group) => ({
      userId: group.userId,
      classTestId: group.classTestId,
      score: group._max.score,
      passed: passedKeys.has(`${group.userId}:${group.classTestId}`),
    }))
    .filter(
      (
        group,
      ): group is {
        userId: string;
        classTestId: string;
        score: number;
        passed: boolean;
      } => group.score !== null,
    );
};

/**
 * Handle GET requests to produce teacher-facing progress summaries for students in a class.
 *
 * Fetches curriculum and enrollments, aggregates per-student metrics (lesson completions, best quiz/test scores,
 * journal/plan counts, tool session stats, and peer review counts), and returns an array of `TeacherStudentProgress`
 * objects scoped to the class. Supports an optional `unitId` query parameter that restricts widget metrics
 * (journals, plans, tools, peer reviews) to lessons within that unit; quiz/test calculations remain class-wide.
 *
 * @param req - The incoming NextRequest; used to read the optional `unitId` query parameter.
 * @param params - Route parameters object containing `classId`.
 * @returns On success, an HTTP JSON response with status 200 and `{ data: TeacherStudentProgress[] }`. On failure,
 * returns an HTTP JSON error response with an appropriate status code (e.g., 401, 400, 403, 404) or a generic error
 * payload when an unexpected error occurs.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const organizationId = session?.user?.organizationId;
    if (!organizationId) {
      return NextResponse.json(
        { error: "No active organization" },
        { status: 400 },
      );
    }

    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId,
        },
      },
      select: {
        role: true,
        status: true,
        suspended: true,
      },
    });

    if (
      !membership ||
      membership.status !== OrganizationMemberStatus.ACTIVE ||
      membership.suspended ||
      membership.role === "STUDENT"
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { classId } = await params;

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: {
        organizationId: true,
        teacherId: true,
        isActive: true,
      },
    });

    if (!cls || !cls.isActive || cls.organizationId !== organizationId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (membership.role === "TEACHER" && cls.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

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
              orderBy: { order: "asc" },
              select: {
                lessons: {
                  select: { id: true },
                },
                quiz: {
                  select: { id: true },
                },
                test: {
                  select: { id: true },
                },
              },
            },
          },
        },
      },
    });

    if (!classCurriculum || !classCurriculum.isActive) {
      return NextResponse.json(
        { error: "No active curriculum found for this class" },
        { status: 404 },
      );
    }

    const enrollments = await prisma.classEnrollment.findMany({
      where: {
        classId,
        isActive: true,
      },
      orderBy: {
        enrolledAt: "asc",
      },
      select: {
        studentId: true,
        student: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    });

    if (enrollments.length === 0) {
      return NextResponse.json({ data: [] }, { status: 200 });
    }

    const studentIds = enrollments.map((enrollment) => enrollment.studentId);
    const unitMeta = precomputeUnitMeta(classCurriculum.units);
    const lessonIds = Array.from(new Set(unitMeta.flatMap((unit) => unit.lessonIds)));
    const quizIds = Array.from(new Set(unitMeta.flatMap((unit) => unit.quizIds)));
    const testIds = Array.from(new Set(unitMeta.flatMap((unit) => unit.testIds)));

    // Optional unit filter for widget counts (journals, plans, tools, peer reviews).
    // Completion/quiz/test averages always remain class-wide.
    const unitIdParam = new URL(req.url).searchParams.get("unitId");
    const selectedUnitMeta = unitIdParam
      ? unitMeta.find((u) => u.id === unitIdParam) ?? null
      : null;
    const widgetLessonIds = selectedUnitMeta
      ? selectedUnitMeta.lessonIds
      : lessonIds;

    const lessonFilter =
      widgetLessonIds.length > 0 ? { classLessonId: { in: widgetLessonIds } } : {};

    const [
      lessonProgress,
      quizScoreGroups,
      testScoreGroups,
      passedTestGroups,
      journalRows,
      planRows,
      toolSessionRows,
      peerReviewRows,
    ] = await Promise.all([
      lessonIds.length > 0
        ? prisma.studentLessonProgress.findMany({
            where: {
              classId,
              userId: { in: studentIds },
              classLessonId: { in: lessonIds },
              status: "COMPLETED",
            },
            select: {
              userId: true,
              classLessonId: true,
            },
          })
        : Promise.resolve([]),
      quizIds.length > 0
        ? prisma.studentQuizSubmission.groupBy({
            by: ["userId", "classQuizId"],
            where: {
              classId,
              userId: { in: studentIds },
              classQuizId: { in: quizIds },
            },
            _max: {
              score: true,
            },
          })
        : Promise.resolve([]),
      testIds.length > 0
        ? prisma.studentTestSubmission.groupBy({
            by: ["userId", "classTestId"],
            where: {
              classId,
              userId: { in: studentIds },
              classTestId: { in: testIds },
            },
            _max: {
              score: true,
            },
          })
        : Promise.resolve([]),
      testIds.length > 0
        ? prisma.studentTestSubmission.groupBy({
            by: ["userId", "classTestId"],
            where: {
              classId,
              userId: { in: studentIds },
              classTestId: { in: testIds },
              passed: true,
            },
            _count: {
              _all: true,
            },
          })
        : Promise.resolve([]),
      // Widget counts — scoped to widgetLessonIds when unitId is provided
      studentIds.length > 0
        ? prisma.studentLessonWorkspace.groupBy({
            by: ["studentId"],
            where: {
              studentId: { in: studentIds },
              journalContent: { not: Prisma.AnyNull },
              lessonProgress: {
                classId,
                ...lessonFilter,
              },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      studentIds.length > 0
        ? prisma.studentLessonWorkspace.groupBy({
            by: ["studentId"],
            where: {
              studentId: { in: studentIds },
              goalPlanData: { not: Prisma.AnyNull },
              lessonProgress: {
                classId,
                ...lessonFilter,
              },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      studentIds.length > 0
        ? prisma.lessonToolSession.findMany({
            where: {
              lessonProgress: {
                classId,
                userId: { in: studentIds },
                ...lessonFilter,
              },
            },
            select: {
              score: true,
              status: true,
              lessonProgress: { select: { userId: true } },
            },
          })
        : Promise.resolve([]),
      studentIds.length > 0
        ? prisma.peerReviewAssignment.findMany({
            where: {
              classId,
              submittedAt: { not: null },
              OR: [
                { reviewerId: { in: studentIds } },
                { revieweeId: { in: studentIds } },
              ],
              ...(widgetLessonIds.length > 0 && widgetLessonIds.length < lessonIds.length
                ? { lessonId: { in: widgetLessonIds } }
                : {}),
            },
            select: { reviewerId: true, revieweeId: true },
          })
        : Promise.resolve([]),
    ]);

    const quizSubmissions = toBestQuizScoreRows(quizScoreGroups);
    const testSubmissions = toBestTestSummaryRows(
      testScoreGroups,
      passedTestGroups,
    );
    const completedLessonsByUser = buildCompletedLessonsByUser(lessonProgress);
    const bestQuizScoresByUser = buildBestQuizScoresByUser(quizSubmissions);
    const bestTestSummariesByUser = buildBestTestSummariesByUser(testSubmissions);
    const journalCountsByUser = buildJournalCountsByUser(journalRows);
    const planCountsByUser = buildPlanCountsByUser(planRows);
    const toolStatsByUser = buildToolStatsByUser(toolSessionRows);
    const peerReviewCountsByUser = buildPeerReviewCountsByUser(peerReviewRows, studentIds);
    const totalLessons = lessonIds.length;
    const unitLessonCounts = unitMeta.map((unit) => unit.lessonIds.length);
    const unitTestCounts = unitMeta.map((unit) => unit.testIds.length);
    const lessonIdToUnitIndex = buildIdToUnitIndexMap(unitMeta, "lessonIds");
    const testIdToUnitIndex = buildIdToUnitIndexMap(unitMeta, "testIds");

    const data: TeacherStudentProgress[] = enrollments.map((enrollment) => {
      const completedLessons = completedLessonsByUser.get(enrollment.studentId) ?? new Set<string>();
      const bestQuizScores = bestQuizScoresByUser.get(enrollment.studentId) ?? new Map<string, number>();
      const bestTestSummaries =
        bestTestSummariesByUser.get(enrollment.studentId) ?? new Map<string, TestSummary>();
      const unitCompletedLessonCounts = new Array<number>(unitMeta.length).fill(0);
      const unitPassedTestCounts = new Array<number>(unitMeta.length).fill(0);

      completedLessons.forEach((lessonId) => {
        const unitIndex = lessonIdToUnitIndex.get(lessonId);

        if (unitIndex !== undefined) {
          unitCompletedLessonCounts[unitIndex] += 1;
        }
      });

      bestTestSummaries.forEach((summary, testId) => {
        if (!summary.passed) return;

        const unitIndex = testIdToUnitIndex.get(testId);

        if (unitIndex !== undefined) {
          unitPassedTestCounts[unitIndex] += 1;
        }
      });

      const unitGates = unitMeta.map((unit, unitIndex) => ({
        name: unit.name,
        allLessonsCompleted:
          unitLessonCounts[unitIndex] === 0 ||
          unitCompletedLessonCounts[unitIndex] === unitLessonCounts[unitIndex],
        hasPassedRequiredTests:
          unitTestCounts[unitIndex] === 0 ||
          unitPassedTestCounts[unitIndex] === unitTestCounts[unitIndex],
      }));

      const toolStats = toolStatsByUser.get(enrollment.studentId);
      const peerCounts = peerReviewCountsByUser.get(enrollment.studentId);

      return {
        userId: enrollment.studentId,
        userName: enrollment.student.name ?? enrollment.student.email ?? "Unknown",
        userEmail: enrollment.student.email ?? "",
        overallPercent:
          totalLessons > 0
            ? Math.round((completedLessons.size / totalLessons) * 100)
            : 0,
        currentUnit: getCurrentUnitNameFromGates(unitGates),
        quizAverage: averageScores(Array.from(bestQuizScores.values())),
        testAverage: averageScores(
          Array.from(bestTestSummaries.values()).map((summary) => summary.score),
        ),
        journalCount: journalCountsByUser.get(enrollment.studentId) ?? 0,
        planCount: planCountsByUser.get(enrollment.studentId) ?? 0,
        toolScoreAvg: toolStats?.avgScore ?? null,
        toolCompletionCount: toolStats?.completionCount ?? 0,
        peerReviewsGiven: peerCounts?.given ?? 0,
        peerReviewsReceived: peerCounts?.received ?? 0,
      };
    });

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to fetch teacher progress.",
      logTag: "[curriculum/classes/teacher/progress][GET]",
    });
  }
}
