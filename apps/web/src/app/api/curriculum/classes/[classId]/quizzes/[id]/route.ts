import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { normalizeStudentOptions } from "@/lib/curriculum/normalize-options";
import { isQuizUnlocked } from "@/lib/curriculum/unlock";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ classId: string; id: string }> },
) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { classId, id: quizId } = await context.params;

    const enrolled = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { id: true, isActive: true },
    });

    if (!enrolled || !enrolled.isActive) {
      return NextResponse.json(
        { error: "Not a member of this class" },
        { status: 403 },
      );
    }

    const classQuiz = await prisma.classCurriculumQuiz.findFirst({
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
      include: {
        questions: {
          orderBy: { order: "asc" },
        },
      },
    });

    if (!classQuiz) {
      return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
    }

    const unlocked = await isQuizUnlocked(userId, classId, quizId);
    if (!unlocked) {
      return NextResponse.json(
        { error: "Complete this week's lessons before opening this quiz." },
        { status: 403 },
      );
    }

    const { _max } = await prisma.studentQuizSubmission.aggregate({
      where: { userId, classQuizId: quizId },
      _max: { score: true },
    });

    const data = {
      id: classQuiz.id,
      title: classQuiz.title,
      questions: classQuiz.questions.map((question) => ({
        id: question.id,
        questionText: question.questionText,
        options: normalizeStudentOptions(question.options, question.id),
        order: question.order,
        teksCode: question.teksCode ?? null,
      })),
      bestScore: _max.score ?? null,
    };

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load quiz.",
      logTag: "[curriculum/classes/quizzes][GET]",
    });
  }
}
