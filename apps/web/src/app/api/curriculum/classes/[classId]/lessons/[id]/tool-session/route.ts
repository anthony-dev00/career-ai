import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { NOT_LAUNCHED } from "@/lib/curriculum/constants";
import type { LessonToolSessionStatus } from "@/lib/curriculum/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; id: string }> };
type SelectedToolSession = {
  status: LessonToolSessionStatus["status"];
  score: number | null;
  completedAt: Date | null;
  cvSessionId: string | null;
  speechSessionId: string | null;
  interviewSessionId: string | null;
  simulationRunId: string | null;
};

const toolSessionWriteSchema = z.object({
  toolType: z.enum([
    "CV_ANALYSIS",
    "SPEECH_COACH",
    "AI_INTERVIEW",
    "WORK_SIMULATION",
  ]),
  sessionId: z.string().trim().min(1),
  status: z.enum(["LAUNCHED", "IN_PROGRESS", "COMPLETED", "ABANDONED"]),
  score: z.number().min(0).max(100).nullable().optional(),
  completedAt: z.string().datetime().nullable().optional(),
});

function selectToolSession() {
  return {
    status: true,
    score: true,
    completedAt: true,
    cvSessionId: true,
    speechSessionId: true,
    interviewSessionId: true,
    simulationRunId: true,
  } as const;
}

function isSerializableConflict(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toolSessionWhereClause(
  lessonProgressId: string,
  toolType: z.infer<typeof toolSessionWriteSchema>["toolType"],
  sessionId: string,
) {
  switch (toolType) {
    case "CV_ANALYSIS":
      return { lessonProgressId, cvSessionId: sessionId };
    case "SPEECH_COACH":
      return { lessonProgressId, speechSessionId: sessionId };
    case "AI_INTERVIEW":
      return { lessonProgressId, interviewSessionId: sessionId };
    case "WORK_SIMULATION":
      return { lessonProgressId, simulationRunId: sessionId };
  }
}

function toolSessionCreateData(
  lessonProgressId: string,
  data: z.infer<typeof toolSessionWriteSchema>,
  completedAt: Date | null,
) {
  const base = {
    lessonProgressId,
    toolType: data.toolType,
    status: data.status,
    score: data.score ?? null,
    completedAt,
  };

  switch (data.toolType) {
    case "CV_ANALYSIS":
      return { ...base, cvSessionId: data.sessionId };
    case "SPEECH_COACH":
      return { ...base, speechSessionId: data.sessionId };
    case "AI_INTERVIEW":
      return { ...base, interviewSessionId: data.sessionId };
    case "WORK_SIMULATION":
      return { ...base, simulationRunId: data.sessionId };
  }
}

function nextProgressState(
  existingStatus: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | null,
  existingCompletedAt: Date | null,
  incomingStatus: z.infer<typeof toolSessionWriteSchema>["status"],
  incomingCompletedAt: Date | null,
) {
  if (existingStatus === "COMPLETED") {
    return {
      status: "COMPLETED" as const,
      completedAt: existingCompletedAt,
    };
  }

  if (incomingStatus === "COMPLETED") {
    return {
      status: "COMPLETED" as const,
      completedAt: incomingCompletedAt,
    };
  }

  return {
    status: "IN_PROGRESS" as const,
    completedAt: existingCompletedAt,
  };
}

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, id: lessonId } = await params;

    const enrollment = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { isActive: true },
    });

    if (!enrollment?.isActive) {
      return NextResponse.json(
        { error: "Not a member of this class" },
        { status: 403 },
      );
    }

    const lessonProgress = await prisma.studentLessonProgress.findFirst({
      where: { userId, classId, classLessonId: lessonId },
      select: { id: true },
    });

    const latest = lessonProgress
      ? await prisma.lessonToolSession.findFirst({
          where: { lessonProgressId: lessonProgress.id },
          orderBy: { createdAt: "desc" },
          select: {
            status: true,
            score: true,
            completedAt: true,
            cvSessionId: true,
            speechSessionId: true,
            interviewSessionId: true,
            simulationRunId: true,
          },
        })
      : null;

    if (!latest) {
      const data: LessonToolSessionStatus = {
        status: NOT_LAUNCHED,
        score: null,
        completedAt: null,
        sessionId: null,
      };
      return NextResponse.json({ data }, { status: 200 });
    }

    const sessionId =
      latest.cvSessionId ??
      latest.speechSessionId ??
      latest.interviewSessionId ??
      latest.simulationRunId ??
      null;

    const data: LessonToolSessionStatus = {
      status: latest.status as LessonToolSessionStatus["status"],
      score: latest.score !== null ? Math.round(latest.score) : null,
      completedAt: latest.completedAt?.toISOString() ?? null,
      sessionId,
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load tool session status.",
      logTag: "[curriculum/classes/lessons/tool-session][GET]",
    });
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, id: lessonId } = await params;

    const enrollment = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { isActive: true },
    });

    if (!enrollment?.isActive) {
      return NextResponse.json(
        { error: "Not a member of this class" },
        { status: 403 },
      );
    }

    const classLesson = await prisma.classCurriculumLesson.findFirst({
      where: {
        id: lessonId,
        classWeek: {
          classUnit: {
            classCurriculum: {
              classId,
            },
          },
        },
      },
      select: { id: true },
    });

    if (!classLesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = toolSessionWriteSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const now = new Date();
    const completedAt =
      parsed.data.status === "COMPLETED"
        ? parsed.data.completedAt
          ? new Date(parsed.data.completedAt)
          : now
        : null;

    let toolSession: SelectedToolSession | null = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        toolSession = await prisma.$transaction(
          async (tx) => {
            const existingProgress = await tx.studentLessonProgress.findUnique({
              where: {
                userId_classLessonId: { userId, classLessonId: lessonId },
              },
              select: {
                id: true,
                status: true,
                completedAt: true,
              },
            });

            const progressState = nextProgressState(
              existingProgress?.status ?? null,
              existingProgress?.completedAt ?? null,
              parsed.data.status,
              completedAt,
            );

            const lessonProgress = existingProgress
              ? await tx.studentLessonProgress.update({
                  where: { id: existingProgress.id },
                  data: {
                    status: progressState.status,
                    completedAt: progressState.completedAt,
                    toolSessionId: parsed.data.sessionId,
                  },
                  select: { id: true },
                })
              : await tx.studentLessonProgress.create({
                  data: {
                    userId,
                    classId,
                    classLessonId: lessonId,
                    status: progressState.status,
                    startedAt: now,
                    completedAt: progressState.completedAt,
                    toolSessionId: parsed.data.sessionId,
                  },
                  select: { id: true },
                });

            const existingSession = await tx.lessonToolSession.findFirst({
              where: toolSessionWhereClause(
                lessonProgress.id,
                parsed.data.toolType,
                parsed.data.sessionId,
              ),
              orderBy: { createdAt: "desc" },
              select: { id: true },
            });

            return existingSession
              ? tx.lessonToolSession.update({
                  where: { id: existingSession.id },
                  data: {
                    status: parsed.data.status,
                    score: parsed.data.score ?? null,
                    completedAt,
                  },
                  select: selectToolSession(),
                })
              : tx.lessonToolSession.create({
                  data: toolSessionCreateData(
                    lessonProgress.id,
                    parsed.data,
                    completedAt,
                  ),
                  select: selectToolSession(),
                });
          },
          {
            isolationLevel: "Serializable",
          },
        );
        break;
      } catch (error) {
        if (!isSerializableConflict(error) || attempt === 2) {
          throw error;
        }

        const jitter = Math.floor(Math.random() * 10);
        await wait(10 * 2 ** attempt + jitter);
      }
    }

    if (!toolSession) {
      throw new Error("Unable to save tool session status.");
    }

    const sessionId =
      toolSession.cvSessionId ??
      toolSession.speechSessionId ??
      toolSession.interviewSessionId ??
      toolSession.simulationRunId ??
      null;

    const data: LessonToolSessionStatus = {
      status: toolSession.status as LessonToolSessionStatus["status"],
      score:
        typeof toolSession.score === "number"
          ? Math.round(toolSession.score)
          : null,
      completedAt: toolSession.completedAt?.toISOString() ?? null,
      sessionId,
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to save tool session status.",
      logTag: "[curriculum/classes/lessons/tool-session][POST]",
    });
  }
}
