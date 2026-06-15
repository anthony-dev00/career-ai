import { prisma } from "@/lib/prisma";
import {
  isClassWeekFullyComplete,
  isWeekOverdue,
} from "@/lib/curriculum/week-pacing";

export type StudentClassPacingSummary = {
  hasOverdueIncomplete: boolean;
  earliestIncompleteDueDate: string | null;
};

/**
 * Compute a student's pacing summary for a class curriculum.
 *
 * Iterates the curriculum's weeks to determine whether any week with a due date is overdue and not fully complete, and to find the earliest due date among incomplete weeks.
 *
 * @returns An object with:
 * - `hasOverdueIncomplete` — `true` if any week with a due date is past due and not fully complete, `false` otherwise.
 * - `earliestIncompleteDueDate` — the ISO string of the earliest due date among incomplete weeks, or `null` if none.
 */
export async function getStudentClassPacingSummary(
  classId: string,
  userId: string,
): Promise<StudentClassPacingSummary> {
  const curriculum = await prisma.classCurriculum.findUnique({
    where: { classId },
    select: {
      units: {
        orderBy: { order: "asc" },
        select: {
          weeks: {
            orderBy: { order: "asc" },
            select: {
              dueDate: true,
              lessons: { select: { id: true } },
              quiz: { select: { id: true } },
              test: { select: { id: true } },
            },
          },
        },
      },
    },
  });

  if (!curriculum) {
    return { hasOverdueIncomplete: false, earliestIncompleteDueDate: null };
  }

  const lessonIds = curriculum.units.flatMap((u) =>
    u.weeks.flatMap((w) => w.lessons.map((l) => l.id)),
  );
  const allQuizIds = curriculum.units.flatMap((u) =>
    u.weeks.map((w) => w.quiz?.id).filter((id): id is string => Boolean(id)),
  );
  const allTestIds = curriculum.units.flatMap((u) =>
    u.weeks.map((w) => w.test?.id).filter((id): id is string => Boolean(id)),
  );

  const [completedRows, quizAttemptGroup, testPassedRows] = await Promise.all([
    lessonIds.length > 0
      ? prisma.studentLessonProgress.findMany({
          where: {
            userId,
            classId,
            classLessonId: { in: lessonIds },
            status: "COMPLETED",
          },
          select: { classLessonId: true },
        })
      : Promise.resolve([]),
    allQuizIds.length > 0
      ? prisma.studentQuizSubmission.groupBy({
          by: ["classQuizId"],
          where: { userId, classId, classQuizId: { in: allQuizIds } },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    allTestIds.length > 0
      ? prisma.studentTestSubmission.groupBy({
          by: ["classTestId"],
          where: {
            userId,
            classId,
            classTestId: { in: allTestIds },
            passed: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const completedLessonIds = new Set(completedRows.map((r) => r.classLessonId));
  const quizAttemptsByQuiz = new Map(
    quizAttemptGroup.map((row) => [row.classQuizId, row._count._all]),
  );
  const testPassedByTest = new Set(testPassedRows.map((r) => r.classTestId));

  const now = new Date();
  let hasOverdueIncomplete = false;
  let earliestIncompleteDue: Date | null = null;

  for (const unit of curriculum.units) {
    for (const week of unit.weeks) {
      const lessonCt = week.lessons.length;
      const lessonsDone = week.lessons.filter((l) =>
        completedLessonIds.has(l.id),
      ).length;
      const hasQuiz = Boolean(week.quiz);
      const hasTest = Boolean(week.test);
      const qAttempts = week.quiz
        ? quizAttemptsByQuiz.get(week.quiz.id) ?? 0
        : 0;
      const tPassed = week.test ? testPassedByTest.has(week.test.id) : false;

      const complete = isClassWeekFullyComplete({
        lessonCount: lessonCt,
        lessonsCompleted: lessonsDone,
        hasQuiz,
        quizAttemptCount: qAttempts,
        hasTest,
        testPassed: tPassed,
      });

      if (week.dueDate && isWeekOverdue(week.dueDate, complete, now)) {
        hasOverdueIncomplete = true;
      }
      if (!complete && week.dueDate) {
        const d = week.dueDate;
        if (!earliestIncompleteDue || d < earliestIncompleteDue) {
          earliestIncompleteDue = d;
        }
      }
    }
  }

  return {
    hasOverdueIncomplete,
    earliestIncompleteDueDate:
      earliestIncompleteDue?.toISOString() ?? null,
  };
}
