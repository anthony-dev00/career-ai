import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { normalizeStudentOptions } from "@/lib/curriculum/normalize-options";
import { isStudentClassTestUnlocked } from "@/lib/curriculum/unlock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ classId: string; id: string }> },
) {
  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, id: testId } = await context.params;

    const enrolled = await prisma.classEnrollment.findFirst({
      where: { classId, studentId: userId },
      select: { id: true, isActive: true },
    });

    if (!enrolled || !enrolled.isActive) {
      return NextResponse.json(
        { error: "Not a member of this class" },
        { status: 403 },
      );
    }

    const classTest = await prisma.classCurriculumTest.findFirst({
      where: {
        id: testId,
        classWeek: {
          classUnit: {
            classCurriculum: {
              classId,
            },
          },
        },
      },
      include: {
        questions: { orderBy: { order: "asc" } },
      },
    });

    if (!classTest) {
      return NextResponse.json({ error: "Test not found" }, { status: 404 });
    }

    const unlocked = await isStudentClassTestUnlocked(userId, classId, testId);
    if (!unlocked) {
      return NextResponse.json(
        {
          error:
            "Complete this week's lessons and quiz before opening this test.",
        },
        { status: 403 },
      );
    }

    const submissions = await prisma.studentTestSubmission.findMany({
      where: { userId, classTestId: testId },
      orderBy: { submittedAt: "desc" },
      select: { score: true, passed: true, attemptNumber: true },
    });

    const attemptsTaken = submissions.length;
    const bestScore =
      attemptsTaken > 0
        ? submissions.reduce(
          (best, s) => (s.score > best ? s.score : best),
          submissions[0].score,
        )
        : null;
    const hasPassed = submissions.some((s) => s.passed);

    return NextResponse.json(
      {
        data: {
          id: classTest.id,
          title: classTest.title,
          questionCount: classTest.questionCount,
          passingScore: classTest.passingScore,
          maxAttempts: classTest.maxAttempts,
          questions: classTest.questions.map((question) => ({
            id: question.id,
            questionText: question.questionText,
            options: normalizeStudentOptions(question.options, question.id),
            order: question.order,
            teksCode: question.teksCode ?? null,
          })),
          attemptsTaken,
          bestScore,
          hasPassed,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load test.",
      logTag: "[curriculum/classes/tests][GET]",
    });
  }
}
