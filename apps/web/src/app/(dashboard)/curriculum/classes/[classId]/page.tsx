import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { CurriculumOverviewClient } from "@/components/curriculum/CurriculumOverviewClient";
import type {
  ClassCurriculumOverview,
  CurriculumOverviewUnit,
  CurriculumOverviewContext,
} from "@/lib/curriculum/types";
import {
  isClassWeekFullyComplete,
  isWeekOverdue,
} from "@/lib/curriculum/week-pacing";
import { unlockOverride } from "@/lib/curriculum/unlock";
import { ClassAnnouncementsSection } from "@/components/curriculum/ClassAnnouncementsSection";

interface PageProps {
  params: Promise<{ classId: string }>;
}

/**
 * Render a class curriculum overview page for the current user.
 *
 * Loads the class curriculum and, for authenticated students, enforces enrollment,
 * aggregates student progress (lesson completions, quiz attempts, test pass status),
 * computes per-unit lock state, overdue/incomplete flags, and earliest incomplete due dates,
 * then renders the client overview component with the assembled overview and context.
 *
 * @param params - Route params promise that resolves to an object containing `classId`
 * @returns The React element that renders the curriculum overview for the specified class
 */
export default async function ClassCurriculumOverviewPage({
  params,
}: PageProps) {
  const { classId } = await params;
  const { userId, session } = await getUser();

  if (!userId) redirect("/login");

  const role =
    (session?.user?.organizationRole as string | undefined) ?? "STUDENT";

  // Students must be enrolled in the class
  if (role === "STUDENT") {
    const enrollment = await prisma.classEnrollment.findFirst({
      where: { classId, studentId: userId },
    });
    if (!enrollment) redirect("/curriculum/browse");
  }

  const classCurriculum = await prisma.classCurriculum.findFirst({
    where: { classId },
    select: {
      class: {
        select: {
          id: true,
          name: true,
          startsAt: true,
          teacher: { select: { name: true } },
        },
      },
      template: {
        select: {
          name: true,
        },
      },
      units: {
        orderBy: { order: "asc" },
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
              dueDate: true,
              lessons: {
                select: {
                  id: true,
                },
              },
              quiz: { select: { id: true } },
              test: { select: { id: true } },
            },
          },
        },
      },
    },
  });

  if (!classCurriculum) redirect("/curriculum/browse");

  const lessonIds = classCurriculum.units.flatMap((unit) =>
    unit.weeks.flatMap((week) => week.lessons.map((lesson) => lesson.id)),
  );

  const completedLessonIds =
    role === "STUDENT" && lessonIds.length > 0
      ? new Set(
          (
            await prisma.studentLessonProgress.findMany({
              where: {
                userId,
                classId,
                classLessonId: { in: lessonIds },
                status: "COMPLETED",
              },
              select: { classLessonId: true },
            })
          ).map((progress) => progress.classLessonId),
        )
      : new Set<string>();

  const allQuizIds = classCurriculum.units.flatMap((unit) =>
    unit.weeks.map((w) => w.quiz?.id).filter((id): id is string => Boolean(id)),
  );
  const allTestIds = classCurriculum.units.flatMap((unit) =>
    unit.weeks.map((w) => w.test?.id).filter((id): id is string => Boolean(id)),
  );

  const [quizAttemptCounts, testSubmissionsRows] =
    role === "STUDENT" && (allQuizIds.length > 0 || allTestIds.length > 0)
      ? await Promise.all([
          allQuizIds.length > 0
            ? prisma.studentQuizSubmission.groupBy({
                by: ["classQuizId"],
                where: {
                  userId,
                  classId,
                  classQuizId: { in: allQuizIds },
                },
                _count: { _all: true },
              })
            : Promise.resolve([]),
          allTestIds.length > 0
            ? prisma.studentTestSubmission.findMany({
                where: {
                  userId,
                  classId,
                  classTestId: { in: allTestIds },
                },
                select: { classTestId: true, passed: true },
              })
            : Promise.resolve([]),
        ])
      : [[], []];

  const quizAttemptsByQuiz = new Map(
    quizAttemptCounts.map((row) => [row.classQuizId, row._count._all]),
  );
  const testPassedByTest = new Map<string, boolean>();
  for (const row of testSubmissionsRows) {
    if (row.passed) {
      testPassedByTest.set(row.classTestId, true);
    }
  }

  // Time-based week unlock: compute global week index for each unit's first week
  const classStartsAt = classCurriculum.class.startsAt;
  const now = new Date();
  let globalWeekIndex = 0;

  const units: CurriculumOverviewUnit[] = classCurriculum.units.map((unit) => {
    const allLessons = unit.weeks.flatMap((w) => w.lessons);
    const lessonCount = allLessons.length;
    const weekCount = unit.weeks.length;

    const lessonsCompleted =
      role === "STUDENT"
        ? allLessons.filter((lesson) => completedLessonIds.has(lesson.id)).length
        : 0;

    const unitCompleted = lessonCount > 0 && lessonsCompleted >= lessonCount;

    // Time-based lock: unit is locked if its first week hasn't unlocked yet
    const unitFirstWeekGlobalIndex = globalWeekIndex;
    globalWeekIndex += weekCount;

    let lockState: CurriculumOverviewUnit["lockState"];

    if (role !== "STUDENT" || unlockOverride.all) {
      // PRE-LAUNCH OVERRIDE: weekly time-based gating is disabled. Completion
      // state still surfaces so the "Completed" badge remains accurate.
      lockState = unitCompleted ? "completed" : "unlocked";
    } else if (!classStartsAt) {
      // Class hasn't started yet — lock everything for students
      lockState = "locked";
    } else {
      const firstWeekUnlockDate = new Date(classStartsAt);
      firstWeekUnlockDate.setDate(
        firstWeekUnlockDate.getDate() + unitFirstWeekGlobalIndex * 7,
      );
      const unitTimeUnlocked = now >= firstWeekUnlockDate;

      if (!unitTimeUnlocked) {
        lockState = "locked";
      } else if (unitCompleted) {
        lockState = "completed";
      } else {
        lockState = "unlocked";
      }
    }

    let hasOverdueIncomplete = false;
    let unitEarliestIncompleteDue: Date | null = null;

    if (role === "STUDENT") {
      for (const week of unit.weeks) {
        const weekLessons = week.lessons;
        const lessonCt = weekLessons.length;
        const lessonsDone = weekLessons.filter((l) =>
          completedLessonIds.has(l.id),
        ).length;
        const hasQuiz = Boolean(week.quiz);
        const hasTest = Boolean(week.test);
        const qAttempts = week.quiz
          ? quizAttemptsByQuiz.get(week.quiz.id) ?? 0
          : 0;
        const tPassed = week.test
          ? testPassedByTest.get(week.test.id) ?? false
          : false;
        const complete = isClassWeekFullyComplete({
          lessonCount: lessonCt,
          lessonsCompleted: lessonsDone,
          hasQuiz,
          quizAttemptCount: qAttempts,
          hasTest,
          testPassed: tPassed,
        });
        if (
          week.dueDate &&
          isWeekOverdue(week.dueDate, complete, now)
        ) {
          hasOverdueIncomplete = true;
        }
        if (!complete && week.dueDate) {
          const d = week.dueDate;
          if (!unitEarliestIncompleteDue || d < unitEarliestIncompleteDue) {
            unitEarliestIncompleteDue = d;
          }
        }
      }
    }

    return {
      id: unit.id,
      name: unit.name,
      description: unit.description,
      order: unit.order,
      teksCode: unit.teksCode,
      toolType: unit.toolType,
      weekCount,
      lessonCount,
      lessonsCompleted: role === "STUDENT" ? lessonsCompleted : undefined,
      lockState,
      hasOverdueIncomplete:
        role === "STUDENT" ? hasOverdueIncomplete : undefined,
      earliestIncompleteDueDate:
        role === "STUDENT" && unitEarliestIncompleteDue
          ? unitEarliestIncompleteDue.toISOString()
          : role === "STUDENT"
            ? null
            : undefined,
    };
  });

  const overview: ClassCurriculumOverview = {
    classId,
    className: classCurriculum.class.name,
    teacherName: classCurriculum.class.teacher?.name ?? "Your Teacher",
    curriculumName: classCurriculum.template.name,
    units,
  };

  const context: CurriculumOverviewContext = {
    kind: "class",
    classId,
    className: classCurriculum.class.name,
    teacherName: classCurriculum.class.teacher?.name ?? "Your Teacher",
  };

  return (
    <CurriculumOverviewClient
      overview={overview}
      context={context}
      announcementsSlot={
        role === "STUDENT" ? (
          <ClassAnnouncementsSection
            classId={classId}
            currentUserId={userId}
            canCompose={false}
            isOrgAdmin={false}
          />
        ) : null
      }
    />
  );
}
