import { prisma } from "@/lib/prisma";
import type { UnlockStatusMap } from "@/lib/curriculum/types";
import { COMPLETED } from "@/lib/curriculum/constants";

// ─────────────────────────────────────────────────────────────────────────────
// PRE-LAUNCH OVERRIDE: the per-unit / per-week / per-lesson / per-quiz /
// per-test lock chain is disabled so students can access everything during the
// pilot. Flip `unlockOverride.all` to `false` to restore the real progression
// logic (all the original predicates are preserved untouched below each check).
// Exported as a mutable object so unit tests can exercise the real logic
// without shipping two versions of the file.
// ─────────────────────────────────────────────────────────────────────────────
export const unlockOverride = { all: true };

export async function isUnitUnlocked(
  userId: string,
  classId: string,
  classUnitId: string,
): Promise<boolean | null> {
  const targetUnit = await prisma.classCurriculumUnit.findFirst({
    where: {
      id: classUnitId,
      classCurriculum: { classId },
    },
    select: { order: true, classCurriculumId: true },
  });
  if (!targetUnit) return null;
  if (unlockOverride.all) return true;

  const prevUnit = await prisma.classCurriculumUnit.findFirst({
    where: {
      classCurriculumId: targetUnit.classCurriculumId,
      order: { lt: targetUnit.order },
    },
    orderBy: { order: "desc" },
    select: {
      weeks: {
        select: {
          lessons: { select: { id: true } },
          test: { select: { id: true } },
        },
      },
    },
  });
  if (!prevUnit) return true;

  const allLessonIds = prevUnit.weeks.flatMap((w) =>
    w.lessons.map((l) => l.id),
  );
  const allTestIds = prevUnit.weeks
    .filter((w) => w.test)
    .map((w) => w.test!.id);

  if (allTestIds.length === 0) return false;

  const completedCount = await prisma.studentLessonProgress.count({
    where: {
      userId,
      classId,
      classLessonId: { in: allLessonIds },
      status: COMPLETED,
    },
  });
  if (completedCount < allLessonIds.length) return false;

  const passedTests = await prisma.studentTestSubmission.findMany({
    where: {
      userId,
      classId,
      classTestId: { in: allTestIds },
      passed: true,
    },
    distinct: ["classTestId"],
    select: { classTestId: true },
  });
  if (passedTests.length < allTestIds.length) return false;

  return true;
}

export async function isLessonUnlocked(
  userId: string,
  classId: string,
  classLessonId: string,
): Promise<boolean | null> {
  const lesson = await prisma.classCurriculumLesson.findFirst({
    where: {
      id: classLessonId,
      classWeek: { classUnit: { classCurriculum: { classId } } },
    },
    select: {
      id: true,
      classWeek: {
        select: {
          classUnit: { select: { id: true } },
        },
      },
    },
  });
  if (!lesson) return null;
  if (unlockOverride.all) return true;

  const unitId = lesson.classWeek.classUnit.id;
  const unitUnlocked = await isUnitUnlocked(userId, classId, unitId);
  if (!unitUnlocked) return false;

  const allUnitLessons = await prisma.classCurriculumLesson.findMany({
    where: {
      classWeek: { classUnit: { id: unitId } },
    },
    orderBy: [{ classWeek: { order: "asc" } }, { order: "asc" }],
    select: { id: true },
  });

  const index = allUnitLessons.findIndex((l) => l.id === classLessonId);
  if (index === -1) return false;
  if (index === 0) return true;

  const prevLessonId = allUnitLessons[index - 1].id;
  const prevProgress = await prisma.studentLessonProgress.findUnique({
    where: { userId_classLessonId: { userId, classLessonId: prevLessonId } },
    select: { status: true },
  });

  return prevProgress?.status === COMPLETED;
}

export async function isQuizUnlocked(
  userId: string,
  classId: string,
  classQuizId: string,
): Promise<boolean | null> {
  const quiz = await prisma.classCurriculumQuiz.findFirst({
    where: {
      id: classQuizId,
      classWeek: { classUnit: { classCurriculum: { classId } } },
    },
    select: {
      classWeek: {
        select: {
          lessons: { select: { id: true } },
          classUnit: { select: { id: true } },
        },
      },
    },
  });
  if (!quiz) return null;
  if (unlockOverride.all) return true;

  const unitId = quiz.classWeek.classUnit.id;
  const unitUnlocked = await isUnitUnlocked(userId, classId, unitId);
  if (!unitUnlocked) return false;

  const lessonIds = quiz.classWeek.lessons.map((l) => l.id);
  if (lessonIds.length === 0) return true;

  const completedCount = await prisma.studentLessonProgress.count({
    where: {
      userId,
      classId,
      classLessonId: { in: lessonIds },
      status: COMPLETED,
    },
  });

  return completedCount === lessonIds.length;
}

export async function isTestUnlocked(
  userId: string,
  classId: string,
  classTestId: string,
): Promise<boolean | null> {
  const test = await prisma.classCurriculumTest.findFirst({
    where: {
      id: classTestId,
      classWeek: { classUnit: { classCurriculum: { classId } } },
    },
    select: {
      classWeek: {
        select: {
          classUnit: {
            select: {
              id: true,
              weeks: {
                select: {
                  quiz: { select: { id: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!test) return null;
  if (unlockOverride.all) return true;

  const unit = test.classWeek.classUnit;
  const unitUnlocked = await isUnitUnlocked(userId, classId, unit.id);
  if (!unitUnlocked) return false;

  const quizIds = unit.weeks
    .filter((w) => w.quiz)
    .map((w) => w.quiz!.id);

  if (quizIds.length === 0) return true;

  const submittedQuizCount = await prisma.studentQuizSubmission.groupBy({
    by: ["classQuizId"],
    where: {
      userId,
      classId,
      classQuizId: { in: quizIds },
    },
  });

  return submittedQuizCount.length === quizIds.length;
}

/**
 * Whether a student may access this unit test (same rules as the class week detail page):
 * unit progression, all lessons in the test's week completed, and if that week has a quiz,
 * at least one quiz attempt.
 */
export async function isStudentClassTestUnlocked(
  userId: string,
  classId: string,
  classTestId: string,
): Promise<boolean | null> {
  const test = await prisma.classCurriculumTest.findFirst({
    where: {
      id: classTestId,
      classWeek: { classUnit: { classCurriculum: { classId } } },
    },
    select: {
      classWeek: {
        select: {
          lessons: { select: { id: true } },
          quiz: { select: { id: true } },
          classUnit: { select: { id: true } },
        },
      },
    },
  });
  if (!test) return null;
  if (unlockOverride.all) return true;

  const unitId = test.classWeek.classUnit.id;
  const unitUnlocked = await isUnitUnlocked(userId, classId, unitId);
  if (!unitUnlocked) return false;

  const lessonIds = test.classWeek.lessons.map((l) => l.id);
  if (lessonIds.length > 0) {
    const completedCount = await prisma.studentLessonProgress.count({
      where: {
        userId,
        classId,
        classLessonId: { in: lessonIds },
        status: COMPLETED,
      },
    });
    if (completedCount !== lessonIds.length) return false;
  }

  const weekQuizId = test.classWeek.quiz?.id;
  if (!weekQuizId) return true;

  const attempts = await prisma.studentQuizSubmission.count({
    where: { userId, classId, classQuizId: weekQuizId },
  });
  return attempts >= 1;
}

export async function getBulkUnlockStatus(
  userId: string,
  classId: string,
  classCurriculumId: string,
): Promise<UnlockStatusMap | null> {
  const [curriculum, lessonProgress, quizSubmissions, passedTests] =
    await Promise.all([
      prisma.classCurriculum.findFirst({
        where: { id: classCurriculumId, classId },
        select: {
          units: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              order: true,
              weeks: {
                orderBy: { order: "asc" },
                select: {
                  lessons: {
                    orderBy: { order: "asc" },
                    select: { id: true },
                  },
                  quiz: { select: { id: true } },
                  test: { select: { id: true } },
                },
              },
            },
          },
        },
      }),
      prisma.studentLessonProgress.findMany({
        where: { userId, classId, status: COMPLETED },
        select: { classLessonId: true },
      }),
      prisma.studentQuizSubmission.findMany({
        where: { userId, classId },
        select: { classQuizId: true },
        distinct: ["classQuizId"],
      }),
      prisma.studentTestSubmission.findMany({
        where: { userId, classId, passed: true },
        select: { classTestId: true },
        distinct: ["classTestId"],
      }),
    ]);

  if (!curriculum) return null;

  if (unlockOverride.all) {
    const open: UnlockStatusMap = { units: {}, lessons: {}, quizzes: {}, tests: {} };
    for (const unit of curriculum.units) {
      open.units[unit.id] = true;
      for (const week of unit.weeks) {
        for (const lesson of week.lessons) open.lessons[lesson.id] = true;
        if (week.quiz) open.quizzes[week.quiz.id] = true;
        if (week.test) open.tests[week.test.id] = true;
      }
    }
    return open;
  }

  const completedLessons = new Set(lessonProgress.map((p) => p.classLessonId));
  const submittedQuizzes = new Set(quizSubmissions.map((s) => s.classQuizId));
  const passedTestSet = new Set(passedTests.map((t) => t.classTestId));

  const result: UnlockStatusMap = {
    units: {},
    lessons: {},
    quizzes: {},
    tests: {},
  };

  // Determine previous unit by `order` for each unit, so bulk unlock matches `isUnitUnlocked`.
  const unitsSortedByOrder = [...curriculum.units].sort(
    (a, b) => a.order - b.order,
  );
  const previousUnitById = new Map<
    string,
    (typeof curriculum.units)[number] | null
  >();
  for (let i = 0; i < unitsSortedByOrder.length; i++) {
    const unit = unitsSortedByOrder[i];
    const prevUnit = i === 0 ? null : unitsSortedByOrder[i - 1];
    previousUnitById.set(unit.id, prevUnit);
  }

  for (const unit of curriculum.units) {
    const prevUnit = previousUnitById.get(unit.id) ?? null;

    let unitUnlocked: boolean;
    if (!prevUnit) {
      // No previous unit by order: first unit is always unlocked.
      unitUnlocked = true;
    } else {
      const prevLessonIds = prevUnit.weeks.flatMap((w) =>
        w.lessons.map((l) => l.id),
      );
      const prevTestIds = prevUnit.weeks
        .filter((w) => w.test)
        .map((w) => w.test!.id);

      const allLessonsCompleted = prevLessonIds.every((id) =>
        completedLessons.has(id),
      );
      const hasTests = prevTestIds.length > 0;
      const allTestsPassed = prevTestIds.every((id) => passedTestSet.has(id));

      unitUnlocked = allLessonsCompleted && hasTests && allTestsPassed;
    }

    result.units[unit.id] = unitUnlocked;

    if (!unitUnlocked) {
      for (const week of unit.weeks) {
        for (const lesson of week.lessons) {
          result.lessons[lesson.id] = false;
        }
        if (week.quiz) result.quizzes[week.quiz.id] = false;
        if (week.test) result.tests[week.test.id] = false;
      }
      continue;
    }

    const allUnitLessons = unit.weeks.flatMap((w) => w.lessons);
    for (let li = 0; li < allUnitLessons.length; li++) {
      const lesson = allUnitLessons[li];
      if (li === 0) {
        result.lessons[lesson.id] = true;
      } else {
        const prevId = allUnitLessons[li - 1].id;
        result.lessons[lesson.id] = completedLessons.has(prevId);
      }
    }

    for (const week of unit.weeks) {
      if (!week.quiz) continue;
      if (week.lessons.length === 0) {
        result.quizzes[week.quiz.id] = true;
      } else {
        result.quizzes[week.quiz.id] = week.lessons.every((l) =>
          completedLessons.has(l.id),
        );
      }
    }

    const unitQuizIds = unit.weeks
      .filter((w) => w.quiz)
      .map((w) => w.quiz!.id);

    for (const week of unit.weeks) {
      if (!week.test) continue;
      if (unitQuizIds.length === 0) {
        result.tests[week.test.id] = true;
      } else {
        result.tests[week.test.id] = unitQuizIds.every((id) =>
          submittedQuizzes.has(id),
        );
      }
    }
  }

  return result;
}
