import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { UnitDetailClient } from "@/components/curriculum/students/UnitDetailClient";
import type { CurriculumUnitDetail } from "@/lib/curriculum/types";
import {
  isClassWeekFullyComplete,
  isWeekOverdue,
} from "@/lib/curriculum/week-pacing";

interface PageProps {
  params: Promise<{
    classId: string;
    unitId: string;
  }>;
}

/**
 * Renders the unit detail page for a given class and unit, assembling per-week progress, locking, and due/overdue state for the current user.
 *
 * This function authenticates the request, enforces student enrollment when applicable, loads the unit and its weeks (including lesson progress, latest quiz/test submissions, and due dates), aggregates quiz attempt and test pass data, computes time-based locks and pacing completion per week, and passes the resulting `unitDetail` model to the client component.
 *
 * @param params - Route parameters promise resolving to an object with `classId` and `unitId`
 * @returns A React element that renders the unit detail UI for the specified class and unit
 *
 * Redirect behavior:
 * - Redirects to `/login` when the user is not authenticated
 * - Redirects to `/curriculum` when a student is not an active enrollee of the class
 * - Redirects to `/curriculum/classes/{classId}` when the specified unit cannot be found
 */
export default async function UnitDetailPage({ params }: PageProps) {
  const { classId, unitId } = await params;

  const { userId, session } = await getUser();
  const role = session?.user?.organizationRole ?? null;
  if (!userId) redirect("/login");

  const classRecord = await prisma.class.findUnique({
    where: { id: classId },
    select: { teacherId: true, organizationId: true },
  });
  const orgId = session?.user?.organizationId ?? null;
  const canExportLessonPlans =
    !!classRecord &&
    orgId === classRecord.organizationId &&
    (role === "ORG_ADMIN" ||
      (role === "TEACHER" && classRecord.teacherId === userId));

  // Students must be enrolled
  if (role === "STUDENT") {
    const enrollment = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { isActive: true },
    });
    if (!enrollment?.isActive) redirect("/curriculum");
  }

  const unit = await prisma.classCurriculumUnit.findFirst({
    where: {
      id: unitId,
      classCurriculum: { classId },
    },
    select: {
      id: true,
      name: true,
      description: true,
      order: true,
      toolType: true,
      teksCode: true,
      weeks: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          weekNumber: true,
          title: true,
          description: true,
          order: true,
          dueDate: true,
          lessons: {
            select: {
              id: true,
              progress: {
                where: { userId, status: "COMPLETED" },
                select: { id: true },
              },
            },
          },
          quiz: {
            select: {
              id: true,
              submissions: {
                where: { userId },
                orderBy: { submittedAt: "desc" },
                take: 1,
                select: { score: true },
              },
            },
          },
          test: {
            select: {
              id: true,
              submissions: {
                where: { userId },
                orderBy: { submittedAt: "desc" },
                take: 1,
                select: { score: true, passed: true },
              },
            },
          },
        },
      },
    },
  });

  if (!unit) redirect(`/curriculum/classes/${classId}`);

  const quizIdsInUnit = unit.weeks
    .map((w) => w.quiz?.id)
    .filter((id): id is string => Boolean(id));
  const testIdsInUnit = unit.weeks
    .map((w) => w.test?.id)
    .filter((id): id is string => Boolean(id));

  const [quizAttemptGroup, testPassedRows] = await Promise.all([
    quizIdsInUnit.length > 0
      ? prisma.studentQuizSubmission.groupBy({
          by: ["classQuizId"],
          where: {
            userId,
            classId,
            classQuizId: { in: quizIdsInUnit },
          },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    testIdsInUnit.length > 0
      ? prisma.studentTestSubmission.groupBy({
          by: ["classTestId"],
          where: {
            userId,
            classId,
            classTestId: { in: testIdsInUnit },
            passed: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const quizAttemptsByQuiz = new Map(
    quizAttemptGroup.map((row) => [row.classQuizId, row._count._all]),
  );
  const testPassedByTest = new Set(
    testPassedRows.map((r) => r.classTestId),
  );

  // Compute time-based week lock for students
  let globalWeekOffset = 0;
  let classStartsAt: Date | null = null;

  if (role === "STUDENT") {
    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: { startsAt: true },
    });
    classStartsAt = cls?.startsAt ?? null;

    // Count weeks in all prior units (units with lower order)
    const priorWeekCount = await prisma.classCurriculumWeek.count({
      where: {
        classUnit: {
          classCurriculum: { classId },
          order: { lt: unit.order },
        },
      },
    });
    globalWeekOffset = priorWeekCount;
  }

  const now = new Date();

  const unitDetail: CurriculumUnitDetail = {
    id: unit.id,
    name: unit.name,
    description: unit.description,
    order: unit.order,
    toolType: unit.toolType,
    teksCode: unit.teksCode,
    weeks: unit.weeks.map((week, idx) => {
      const lessonCount = week.lessons.length;
      const lessonsCompleted = week.lessons.filter((l) => l.progress.length > 0).length;
      const latestQuiz = week.quiz?.submissions[0] ?? null;
      const latestTest = week.test?.submissions[0] ?? null;
      const quizAttemptCount = week.quiz
        ? quizAttemptsByQuiz.get(week.quiz.id) ?? 0
        : 0;
      const testPassedFlag = week.test
        ? testPassedByTest.has(week.test.id)
        : false;

      // Time-based lock for students
      let isLocked = false;
      let unlocksAt: string | undefined;

      if (role === "STUDENT") {
        if (!classStartsAt) {
          isLocked = true;
        } else {
          const weekGlobalIndex = globalWeekOffset + idx;
          const weekUnlockDate = new Date(classStartsAt);
          weekUnlockDate.setDate(weekUnlockDate.getDate() + weekGlobalIndex * 7);
          if (now < weekUnlockDate) {
            isLocked = true;
            unlocksAt = weekUnlockDate.toISOString();
          }
        }
      }

      const pacingComplete = isClassWeekFullyComplete({
        lessonCount,
        lessonsCompleted,
        hasQuiz: Boolean(week.quiz),
        quizAttemptCount,
        hasTest: Boolean(week.test),
        testPassed: testPassedFlag,
      });

      const dueIso = week.dueDate?.toISOString() ?? null;
      const overdueFlag =
        role === "STUDENT" && week.dueDate
          ? isWeekOverdue(week.dueDate, pacingComplete, now)
          : false;

      return {
        id: week.id,
        weekNumber: week.weekNumber,
        title: week.title,
        description: week.description,
        order: week.order,
        lessonCount,
        hasQuiz: Boolean(week.quiz),
        hasTest: Boolean(week.test),
        quizId: week.quiz?.id ?? null,
        testId: week.test?.id ?? null,
        lessonsCompleted,
        quizScore: latestQuiz?.score ?? null,
        testScore: latestTest?.score ?? null,
        testPassed: latestTest?.passed ?? null,
        isLocked,
        unlocksAt,
        dueDate: dueIso,
        isOverdue: overdueFlag,
      };
    }),
  };

  return (
    <UnitDetailClient
      unit={unitDetail}
      classId={classId}
      canExportLessonPlans={canExportLessonPlans}
    />
  );
}
