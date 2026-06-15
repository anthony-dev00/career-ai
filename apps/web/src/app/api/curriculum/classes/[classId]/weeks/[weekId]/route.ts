import { NextRequest, NextResponse } from "next/server";

import type { CurriculumWeekDetail } from "@/lib/curriculum/types";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

/**
 * Determine whether a user has student or staff access for a given class.
 *
 * @param userId - The ID of the requesting user
 * @param classId - The ID of the class to check access against
 * @returns `'student'` if the user is an active enrolled student in the class, `'staff'` if the user is the class teacher or an active organization admin for the class's organization, `null` if the class does not exist or the user has no access
 */
async function weekDetailAccess(
  userId: string,
  classId: string,
): Promise<"student" | "staff" | null> {
  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId: userId } },
    select: { isActive: true },
  });
  if (enrollment?.isActive) return "student";

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: { teacherId: true, organizationId: true },
  });
  if (!cls) return null;
  if (cls.teacherId === userId) return "staff";

  const member = await prisma.organizationMember.findFirst({
    where: {
      organizationId: cls.organizationId,
      userId,
      status: "ACTIVE",
      role: "ORG_ADMIN",
    },
    select: { id: true },
  });
  if (member) return "staff";

  return null;
}

/**
 * Return a CurriculumWeekDetail for the specified class week, scoped to the requesting user's access level.
 *
 * Enforces authentication and authorization (student or staff preview), loads lesson progress, quiz best score,
 * and test statistics appropriate for the user's role, and returns JSON or JSON error objects for failure cases.
 *
 * @param params - Promise resolving to route parameters `{ classId, weekId }`
 * @returns An object with `data: CurriculumWeekDetail` on success; on failure returns a JSON error object with status
 * `401` (Unauthorized), `403` (Forbidden), or `404` (Not found).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string; weekId: string }> },
) {
  const { userId } = await getUser();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { classId, weekId } = await params;

  const access = await weekDetailAccess(userId, classId);
  if (!access) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const preview = access === "staff";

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
      order: true,
      lessons: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          title: true,
          objective: true,
          order: true,
          durationMinutes: true,
          teksCode: true,
          teksStandard: { select: { description: true } },
          progress: preview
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
          submissions: preview
            ? { select: { id: true }, take: 0 }
            : {
                where: { userId },
                orderBy: { score: "desc" },
                take: 1,
                select: { score: true },
              },
          questions: { select: { id: true } },
        },
      },
      test: {
        select: {
          id: true,
          title: true,
          questionCount: true,
          passingScore: true,
          maxAttempts: true,
          submissions: preview
            ? { select: { id: true }, take: 0 }
            : {
                where: { userId },
                select: { id: true, score: true, passed: true },
              },
        },
      },
    },
  });

  if (!week) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const lessons = week.lessons.map((lesson, idx) => {
    const isCompleted = preview ? false : lesson.progress.length > 0;
    let isUnlocked = true;
    if (!preview && idx > 0) {
      const prev = week.lessons[idx - 1];
      isUnlocked = prev.progress.length > 0;
    }
    if (preview) {
      isUnlocked = true;
    }
    return {
      id: lesson.id,
      title: lesson.title,
      objective: lesson.objective,
      order: lesson.order,
      durationMinutes: lesson.durationMinutes,
      teksCode: lesson.teksCode,
      teksObjective: lesson.teksStandard?.description ?? null,
      isCompleted,
      isUnlocked,
    };
  });

  const quizSub =
    !preview && week.quiz?.submissions?.[0] && "score" in week.quiz.submissions[0]
      ? week.quiz.submissions[0]
      : null;
  const bestQuiz = quizSub?.score ?? null;

  const testSubsRaw =
    !preview && week.test?.submissions
      ? (week.test.submissions as { score: number; passed: boolean }[])
      : [];
  const attemptsTaken = testSubsRaw.length;
  const hasPassed = testSubsRaw.some((s) => s.passed);
  const bestTest =
    testSubsRaw.length > 0
      ? Math.max(...testSubsRaw.map((s) => s.score))
      : null;

  const data: CurriculumWeekDetail = {
    id: week.id,
    weekNumber: week.weekNumber,
    title: week.title,
    description: week.description,
    order: week.order,
    lessons,
    quiz: week.quiz
      ? {
          id: week.quiz.id,
          title: week.quiz.title,
          questionCount: week.quiz.questions.length,
          bestScore: bestQuiz,
        }
      : null,
    test: week.test
      ? {
          id: week.test.id,
          title: week.test.title,
          questionCount: week.test.questionCount,
          passingScore: week.test.passingScore,
          maxAttempts: week.test.maxAttempts,
          attemptsTaken,
          bestScore: bestTest,
          hasPassed,
        }
      : null,
  };

  return NextResponse.json({ data });
}
