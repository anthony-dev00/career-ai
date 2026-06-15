import { cache } from "react";

import { prisma } from "@/lib/prisma";
import type {
  StudentProgressMap,
  CurriculumProgressStatus,
} from "@/lib/curriculum/types";
import { isUnitUnlockedFromGates } from "@/lib/curriculum/progression";

function fetchCurriculum(classId: string, userId: string) {
  return prisma.classCurriculum.findUnique({
    where: { classId },
    select: {
      id: true,
      units: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          name: true,
          order: true,
          weeks: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              weekNumber: true,
              lessons: {
                orderBy: { order: "asc" },
                select: {
                  id: true,
                  progress: {
                    where: { userId },
                    select: { status: true },
                    take: 1,
                  },
                },
              },
              quiz: {
                select: {
                  submissions: {
                    where: { userId },
                    orderBy: { score: "desc" },
                    select: { score: true },
                    take: 1,
                  },
                },
              },
              test: {
                select: {
                  submissions: {
                    where: { userId },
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
}

export const getStudentProgress = cache(getStudentProgressUncached);

async function getStudentProgressUncached(
  userId: string,
  classId: string,
): Promise<StudentProgressMap | null> {
  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId: userId } },
    select: { isActive: true },
  });
  if (!enrollment?.isActive) return null;

  const curriculum = await fetchCurriculum(classId, userId);
  if (!curriculum) return null;

  let totalLessonsAll = 0;
  let completedLessonsAll = 0;
  const unitGates = curriculum.units.map((unit) => {
    const allLessonsCompleted = unit.weeks.every((week) =>
      week.lessons.every((lesson) => lesson.progress[0]?.status === "COMPLETED"),
    );
    const weeksWithTests = unit.weeks.filter((week) => week.test);

    return {
      name: unit.name,
      allLessonsCompleted,
      hasPassedRequiredTests:
        weeksWithTests.length === 0 ||
        weeksWithTests.every((week) =>
          week.test!.submissions.some((submission) => submission.passed),
        ),
    };
  });

  const units = curriculum.units.map((unit, unitIndex) => {
    let unitTotalLessons = 0;
    let unitCompletedLessons = 0;

    const weeks = unit.weeks.map((week) => {
      const lessonsTotal = week.lessons.length;
      const lessonsCompleted = week.lessons.filter(
        (l) => l.progress[0]?.status === "COMPLETED",
      ).length;

      unitTotalLessons += lessonsTotal;
      unitCompletedLessons += lessonsCompleted;

      return {
        weekId: week.id,
        weekNumber: week.weekNumber,
        lessonsTotal,
        lessonsCompleted,
        quizBestScore: week.quiz?.submissions[0]?.score ?? null,
        testBestScore: week.test?.submissions[0]?.score ?? null,
        testPassed: week.test
          ? week.test.submissions.length > 0
            ? week.test.submissions.some((submission) => submission.passed)
            : null
          : null,
      };
    });

    totalLessonsAll += unitTotalLessons;
    completedLessonsAll += unitCompletedLessons;

    const completionPercent =
      unitTotalLessons === 0
        ? 0
        : Math.round((unitCompletedLessons / unitTotalLessons) * 100);

    return {
      unitId: unit.id,
      unitName: unit.name,
      isUnlocked: isUnitUnlockedFromGates(unitIndex, unitGates),
      completionPercent,
      weeks,
    };
  });

  const overallPercent =
    totalLessonsAll === 0
      ? 0
      : Math.round((completedLessonsAll / totalLessonsAll) * 100);

  return {
    classId,
    classCurriculumId: curriculum.id,
    overallPercent,
    units,
  };
}

export async function getLessonCompletionStatus(
  userId: string,
  classId: string,
  classLessonId: string,
): Promise<CurriculumProgressStatus | null> {
  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId: userId } },
    select: { isActive: true },
  });
  if (!enrollment?.isActive) return null;

  const record = await prisma.studentLessonProgress.findUnique({
    where: { userId_classLessonId: { userId, classLessonId } },
    select: {
      status: true,
      classLesson: {
        select: { classWeek: { select: { classUnit: { select: { classCurriculum: { select: { classId: true } } } } } } },
      },
    },
  });
  if (!record) {
    const lesson = await prisma.classCurriculumLesson.findUnique({
      where: { id: classLessonId },
      select: { classWeek: { select: { classUnit: { select: { classCurriculum: { select: { classId: true } } } } } } },
    });
    if (!lesson || lesson.classWeek.classUnit.classCurriculum.classId !== classId) {
      return null;
    }
    return "NOT_STARTED";
  }
  if (record.classLesson.classWeek.classUnit.classCurriculum.classId !== classId) {
    return null;
  }
  return record.status;
}

export async function getWeekLessonCompletionCount(
  userId: string,
  classId: string,
  classWeekId: string,
): Promise<{ total: number; completed: number } | null> {
  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId: userId } },
    select: { isActive: true },
  });
  if (!enrollment?.isActive) return null;

  const week = await prisma.classCurriculumWeek.findUnique({
    where: { id: classWeekId },
    select: {
      classUnit: {
        select: { classCurriculum: { select: { classId: true } } },
      },
      lessons: {
        select: {
          progress: {
            where: { userId },
            select: { status: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!week || week.classUnit.classCurriculum.classId !== classId) {
    return null;
  }

  const total = week.lessons.length;
  const completed = week.lessons.filter(
    (l) => l.progress[0]?.status === "COMPLETED",
  ).length;

  return { total, completed };
}
