import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { WeekDetailClient } from "@/components/curriculum/students/WeekDetailClient";
import { getLessonPlateForRead } from "@/lib/curriculum/lesson-reader";
import {
  isClassWeekFullyComplete,
  isWeekOverdue,
  weekPacingProgressPercent,
} from "@/lib/curriculum/week-pacing";

interface PageProps {
  params: Promise<{
    classId: string;
    weekId: string;
  }>;
}

/**
 * Render the week detail UI for a class week by fetching user access, curriculum data, and derived pacing/progress state.
 *
 * @param params - A promise that resolves to route parameters containing `classId` and `weekId`
 * @returns The WeekDetailClient React element populated with week content, lesson state, assessment summaries, and access flags
 */
export default async function WeekDetailPage({ params }: PageProps) {
  const { classId, weekId } = await params;

  const { userId } = await getUser();
  if (!userId) redirect("/login");

  const [enrollment, cls] = await Promise.all([
    prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { isActive: true },
    }),
    prisma.class.findUnique({
      where: { id: classId },
      select: { teacherId: true, organizationId: true },
    }),
  ]);

  const isEnrolledStudent = enrollment?.isActive === true;
  const isTeacher = cls?.teacherId === userId;

  let isOrgAdmin = false;
  if (!isEnrolledStudent && !isTeacher && cls?.organizationId) {
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: cls.organizationId,
          userId,
        },
      },
      select: { role: true },
    });
    isOrgAdmin = membership?.role === "ORG_ADMIN";
  }

  if (!isEnrolledStudent && !isTeacher && !isOrgAdmin) {
    redirect("/curriculum");
  }

  const canEdit = isTeacher || isOrgAdmin;

  const week = await prisma.classCurriculumWeek.findFirst({
    where: {
      id: weekId,
      classUnit: { classCurriculum: { classId } },
    },
    select: {
      id: true,
      weekNumber: true,
      title: true,
      description: true,
      dueDate: true,
      classUnit: {
        select: {
          name: true,
          classCurriculum: {
            select: { classId: true },
          },
        },
      },
      lessons: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          title: true,
          objective: true,
          order: true,
          durationMinutes: true,
          vocabulary: true,
          teksCode: true,
          toolActivityConfig: true,
          progress: canEdit
            ? { select: { id: true }, take: 0 }
            : {
                where: { userId, status: "COMPLETED" },
                select: { id: true },
              },
        },
      },
      quiz: {
        select: {
          id: true,
          title: true,
          _count: { select: { questions: true } },
        },
      },
      test: {
        select: {
          id: true,
          title: true,
          questionCount: true,
          passingScore: true,
          maxAttempts: true,
        },
      },
    },
  });

  if (!week) notFound();

  // Materialize each lesson's Plate content in parallel. Weeks pages are
  // not request-hot (a student hits one week at a time, typically ≤ 5
  // lessons), so N round-trips is acceptable. A bulk-materialize helper
  // can replace this later if it becomes a latency issue.
  const lessons = await Promise.all(
    week.lessons.map(async (lesson, idx) => {
      const isCompleted = !canEdit && lesson.progress.length > 0;
      let isUnlocked = true;

      if (!canEdit && idx > 0) {
        const prev = week.lessons[idx - 1];
        isUnlocked = prev.progress.length > 0;
      }

      const toolType =
        lesson.toolActivityConfig &&
        typeof lesson.toolActivityConfig === "object" &&
        "toolType" in lesson.toolActivityConfig
          ? (lesson.toolActivityConfig as { toolType?: string }).toolType ?? null
          : null;

      const plateResult = await getLessonPlateForRead({
        lessonId: lesson.id,
        classId,
      });

      return {
        id: lesson.id,
        title: lesson.title,
        objective: lesson.objective,
        order: lesson.order,
        instructionContent: (plateResult?.plate as unknown[] | null) ?? null,
        durationMinutes: lesson.durationMinutes,
        vocabulary: lesson.vocabulary,
        teksCode: lesson.teksCode,
        toolType,
        isCompleted,
        isUnlocked,
      };
    }),
  );

  const lessonCount = lessons.length;
  const lessonsCompleted = lessons.filter((l) => l.isCompleted).length;
  const allLessonsDone =
    lessonCount === 0 || lessons.every((l) => l.isCompleted);

  let quizAttemptCount = 0;
  let quizBestScore: number | null = null;
  let testAttemptsTaken = 0;
  let testBestScore: number | null = null;
  let testPassedFlag = false;

  if (!canEdit && week.quiz) {
    const agg = await prisma.studentQuizSubmission.aggregate({
      where: { userId, classId, classQuizId: week.quiz.id },
      _max: { score: true },
      _count: { _all: true },
    });
    quizAttemptCount = agg._count._all;
    quizBestScore = agg._max.score ?? null;
  }

  if (!canEdit && week.test) {
    const rows = await prisma.studentTestSubmission.findMany({
      where: { userId, classId, classTestId: week.test.id },
      select: { score: true, passed: true },
      orderBy: { submittedAt: "desc" },
      take: 100,
    });
    testAttemptsTaken = rows.length;
    testPassedFlag = rows.some((r) => r.passed);
    testBestScore = rows.length > 0 ? Math.max(...rows.map((r) => r.score)) : null;
  }

  const hasQuiz = Boolean(week.quiz);
  const hasTest = Boolean(week.test);

  const pacingComplete = isClassWeekFullyComplete({
    lessonCount,
    lessonsCompleted,
    hasQuiz,
    quizAttemptCount,
    hasTest,
    testPassed: testPassedFlag,
  });

  const now = new Date();
  const dueIso = week.dueDate?.toISOString() ?? null;
  const overdueFlag =
    !canEdit && week.dueDate
      ? isWeekOverdue(week.dueDate, pacingComplete, now)
      : false;

  const weekProgressPercent = weekPacingProgressPercent({
    lessonCount,
    lessonsCompleted,
    hasQuiz,
    quizAttemptCount,
    hasTest,
    testPassed: testPassedFlag,
  });

  const quizUnlocked = canEdit || allLessonsDone;
  const testUnlocked =
    canEdit || (allLessonsDone && (!hasQuiz || quizAttemptCount >= 1));

  return (
    <WeekDetailClient
      classId={classId}
      weekNumber={week.weekNumber}
      weekTitle={week.title}
      weekDescription={week.description}
      unitName={week.classUnit.name}
      lessons={lessons}
      canEdit={canEdit}
      dueDate={dueIso}
      isOverdue={overdueFlag}
      weekProgressPercent={weekProgressPercent}
      quizCard={
        week.quiz
          ? {
              id: week.quiz.id,
              title: week.quiz.title,
              questionCount: week.quiz._count.questions,
              bestScore: canEdit ? null : quizBestScore,
              attemptCount: canEdit ? 0 : quizAttemptCount,
              unlocked: quizUnlocked,
            }
          : null
      }
      testCard={
        week.test
          ? {
              id: week.test.id,
              title: week.test.title,
              questionCount: week.test.questionCount,
              passingScore: week.test.passingScore,
              maxAttempts: week.test.maxAttempts,
              attemptsTaken: canEdit ? 0 : testAttemptsTaken,
              bestScore: canEdit ? null : testBestScore,
              passed: canEdit ? null : testPassedFlag,
              unlocked: testUnlocked,
            }
          : null
      }
    />
  );
}
