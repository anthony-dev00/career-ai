import { NextRequest, NextResponse } from "next/server";

import type { CurriculumQuestionDetail, QuestionOption } from "@/lib/curriculum/types";
import { teacherEditQuestionSchema } from "@/lib/curriculum/validation";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

type Params = { params: Promise<{ classId: string; id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId, id: questionId } = await params;

    // Verify class exists in this org and teacher owns it (for TEACHER role)
    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true, teacherId: true, isActive: true },
    });

    if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && cls.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body" },
        { status: 400 },
      );
    }

    const parsed = teacherEditQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    // Require at least one updatable field to be provided
    const { questionText, options, explanation } = parsed.data;
    if (questionText === undefined && options === undefined && explanation === undefined) {
      return NextResponse.json(
        {
          error:
            "No updatable fields provided. Provide at least one of questionText, options, or explanation.",
        },
        { status: 400 },
      );
    }

    // Enforce exactly one correct option when options are provided
    if (parsed.data.options !== undefined) {
      const correctCount = parsed.data.options.filter((o) => o.isCorrect).length;
      if (correctCount !== 1) {
        return NextResponse.json(
          { error: "Exactly one option must be marked as correct" },
          { status: 400 },
        );
      }
    }

    // Find the question and verify it belongs to this class's curriculum
    const question = await prisma.classCurriculumQuestion.findFirst({
      where: {
        id: questionId,
        OR: [
          {
            classQuiz: {
              classWeek: {
                classUnit: {
                  classCurriculum: { classId },
                },
              },
            },
          },
          {
            classTest: {
              classWeek: {
                classUnit: {
                  classCurriculum: { classId },
                },
              },
            },
          },
        ],
      },
      select: {
        id: true,
      },
    });

    if (!question) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 });
    }

    const updated = await prisma.classCurriculumQuestion.update({
      where: { id: questionId },
      data: {
        ...(parsed.data.questionText !== undefined && {
          questionText: parsed.data.questionText,
        }),
        ...(parsed.data.options !== undefined && {
          options: parsed.data.options,
        }),
        ...(parsed.data.explanation !== undefined && {
          explanation: parsed.data.explanation,
        }),
      },
      select: {
        id: true,
        questionText: true,
        options: true,
        explanation: true,
        order: true,
        teksCode: true,
      },
    });

    const data: CurriculumQuestionDetail = {
      id: updated.id,
      questionText: updated.questionText,
      options: updated.options as unknown as QuestionOption[],
      explanation: updated.explanation ?? null,
      order: updated.order,
      teksCode: updated.teksCode ?? null,
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update question.",
      logTag: "[curriculum/classes/questions][PATCH]",
    });
  }
}
