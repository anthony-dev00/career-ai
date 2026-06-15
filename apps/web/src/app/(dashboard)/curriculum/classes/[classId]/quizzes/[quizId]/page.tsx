import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { QuizTakingClient } from "@/components/curriculum/quiz/QuizTakingClient";
import { QuizBrowseClient } from "@/components/curriculum/quiz/QuizBrowseClient";
import type { QuizDetail, CurriculumQuestionDetail } from "@/lib/curriculum/types";
import {
  normalizeQuestionOptions,
  normalizeStudentOptions,
} from "@/lib/curriculum/normalize-options";
import { isQuizUnlocked } from "@/lib/curriculum/unlock";

interface PageProps {
  params: Promise<{
    classId: string;
    quizId: string;
  }>;
  searchParams: Promise<{
    viewAs?: string;
  }>;
}

export default async function QuizTakingPage({ params, searchParams }: PageProps) {
  const { classId, quizId } = await params;
  const { viewAs } = await searchParams;
  const { userId } = await getUser();

  if (!userId) redirect("/login");

  // ── Determine access: enrolled student OR org staff ──────────────────────

  const [enrollment, cls] = await Promise.all([
    prisma.classEnrollment.findFirst({
      where: { classId, studentId: userId },
    }),
    prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true },
    }),
  ]);

  let isStaff = false;

  if (!enrollment) {
    // Not enrolled — check if user is a teacher or org admin
    if (!cls) redirect("/curriculum");

    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: cls.organizationId,
          userId,
        },
      },
      select: { role: true },
    });

    if (!membership || membership.role === "STUDENT") {
      redirect("/curriculum");
    }

    isStaff = true;
  }

  // ── Fetch quiz ──────────────────────────────────────────────────────────

  const quiz = await prisma.classCurriculumQuiz.findFirst({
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
      title: true,
      classWeek: {
        select: {
          id: true,
          title: true,
          classUnit: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
      questions: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          questionText: true,
          order: true,
          teksCode: true,
          explanation: true,
          options: true,
        },
      },
      ...(isStaff
        ? {}
        : {
            submissions: {
              where: { userId },
              orderBy: { submittedAt: "desc" as const },
              take: 1,
              select: { score: true },
            },
          }),
    },
  });

  if (!quiz) notFound();

  const unitTitle = quiz.classWeek.classUnit.name;
  const weekTitle = quiz.classWeek.title;
  const unitId = quiz.classWeek.classUnit.id;
  const weekId = quiz.classWeek.id;

  if (!isStaff) {
    const unlocked = await isQuizUnlocked(userId, classId, quizId);
    if (!unlocked) {
      redirect(`/curriculum/classes/${classId}/weeks/${weekId}`);
    }
  }

  // ── Staff browse or student-preview mode ─────────────────────────────

  if (isStaff) {
    const viewAsStudent = viewAs === "student";

    if (viewAsStudent) {
      // Staff previewing student experience (readonly — no submit)
      const quizPreview: QuizDetail = {
        id: quiz.id,
        title: quiz.title,
        questions: quiz.questions.map((q) => ({
          id: q.id,
          questionText: q.questionText,
          order: q.order,
          teksCode: q.teksCode,
          options: normalizeStudentOptions(q.options, q.id),
        })),
        bestScore: null,
      };

      return (
        <QuizTakingClient
          quiz={quizPreview}
          classId={classId}
          unitTitle={unitTitle}
          weekTitle={weekTitle}
          unitId={unitId}
          weekId={weekId}
          readonly
        />
      );
    }

    const staffQuestions: CurriculumQuestionDetail[] = quiz.questions.map(
      (q) => ({
        id: q.id,
        questionText: q.questionText,
        order: q.order,
        teksCode: q.teksCode,
        explanation: q.explanation,
        options: normalizeQuestionOptions(q.options, q.id),
      }),
    );

    return (
      <QuizBrowseClient
        quiz={{
          id: quiz.id,
          title: quiz.title,
          questions: staffQuestions,
        }}
        classId={classId}
        unitTitle={unitTitle}
        weekTitle={weekTitle}
      />
    );
  }

  // ── Student taking mode ────────────────────────────────────────────────

  const submissions =
    "submissions" in quiz
      ? (quiz.submissions as Array<{ score: number }>)
      : [];
  const bestScore =
    submissions.length > 0 ? Math.round(submissions[0].score) : null;

  const quizDetail: QuizDetail = {
    id: quiz.id,
    title: quiz.title,
    questions: quiz.questions.map((q) => ({
      id: q.id,
      questionText: q.questionText,
      order: q.order,
      teksCode: q.teksCode,
      options: normalizeStudentOptions(q.options, q.id),
    })),
    bestScore,
  };

  return (
    <QuizTakingClient
      quiz={quizDetail}
      classId={classId}
      unitTitle={unitTitle}
      weekTitle={weekTitle}
      unitId={unitId}
      weekId={weekId}
    />
  );
}
