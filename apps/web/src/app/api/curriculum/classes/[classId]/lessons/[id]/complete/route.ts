import { NextRequest, NextResponse } from "next/server";

import type { LessonCompleteResponse } from "@/lib/curriculum/types";
import { lessonCompleteSchema } from "@/lib/curriculum/validation";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  computeOverallAverage,
  computeScoreAverages,
} from "@/lib/interview-metrics";
import { getUser } from "@/utils/auth";
import { notifyTeacherLessonCompleted } from "@/lib/notifications/service";

/**
 * Determines whether a value represents a Prisma serialization conflict error.
 *
 * @param error - Value to inspect for a `code` property matching `"P2034"`
 * @returns `true` if `error` is an object with `code === "P2034"`, `false` otherwise
 */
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

function getConfiguredToolType(config: unknown): string | null {
  if (
    !config ||
    typeof config !== "object" ||
    Array.isArray(config) ||
    typeof (config as { toolType?: unknown }).toolType !== "string"
  ) {
    return null;
  }

  return (config as { toolType: string }).toolType;
}

/**
 * Handle a lesson completion submission from an authenticated student, validate and persist progress, and optionally notify the class teacher.
 *
 * Validates request body and user membership, records the lesson as completed (including optional tool session data and computed interview score), retries transactional persistence on serializable conflicts, and triggers a fire-and-forget teacher notification when the class has a teacher. Returns a JSON response containing the completed status and timestamp on success or an appropriate error response.
 *
 * @param request - The incoming Next.js request for the POST route
 * @param context - Route context whose `params` promise resolves to an object with `classId` and `id` (lesson id)
 * @returns An HTTP JSON response: on success `{ data: LessonCompleteResponse }` with `status: "COMPLETED"` and `completedAt`; on failure a JSON error response with an appropriate HTTP status code
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ classId: string; id: string }> },
) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, id: lessonId } = await context.params;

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

    const body = await request.json().catch(() => ({}));
    const parsed = lessonCompleteSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const {
      reflection,
      toolSessionId,
      toolType: requestToolType,
      score,
    } = parsed.data;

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
      select: { id: true, toolActivityConfig: true },
    });

    if (!classLesson) {
      return NextResponse.json(
        { error: "Lesson not found" },
        { status: 404 },
      );
    }

    const configuredToolType = getConfiguredToolType(
      classLesson.toolActivityConfig,
    );
    const now = new Date();
    const safeScore = Number.isFinite(score) ? score : null;

    const interviewCompletion =
      toolSessionId && configuredToolType === "AI_INTERVIEW"
        ? await prisma.interviewSession.findFirst({
            where: {
              id: toolSessionId,
              userId,
              status: "completed",
              endedAt: { not: null },
            },
            select: {
              id: true,
              metadata: true,
              scores: {
                select: {
                  contentScore: true,
                  technicalDepthScore: true,
                  behavioralStructureScore: true,
                  seniorityScore: true,
                  concisenessScore: true,
                  relevanceScore: true,
                  communicationClarityScore: true,
                  confidenceScore: true,
                },
              },
            },
          })
        : null;

    if (toolSessionId && configuredToolType === "AI_INTERVIEW" && !interviewCompletion) {
      return NextResponse.json(
        { error: "Interview session not found or not yet completed" },
        { status: 404 },
      );
    }

    // Validate curriculum linkage: the interview must belong to this specific lesson/class
    if (interviewCompletion) {
      const meta = interviewCompletion.metadata as Record<string, unknown> | null;
      const curriculum = meta?.curriculum as Record<string, unknown> | undefined;
      const linkedClassId = curriculum?.curriculumClassId as string | undefined;
      const linkedLessonId = curriculum?.curriculumLessonId as string | undefined;

      if (linkedClassId !== classId || linkedLessonId !== lessonId) {
        return NextResponse.json(
          { error: "Interview session does not match this lesson" },
          { status: 404 },
        );
      }
    }

    const interviewScore = interviewCompletion
      ? computeOverallAverage(computeScoreAverages(interviewCompletion.scores))
      : null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await prisma.$transaction(
          async (tx) => {
            const lessonProgress = await tx.studentLessonProgress.upsert({
              where: {
                userId_classLessonId: { userId, classLessonId: lessonId },
              },
              update: {
                status: "COMPLETED",
                completedAt: now,
                reflection: reflection ?? undefined,
                toolSessionId: toolSessionId ?? undefined,
              },
              create: {
                userId,
                classLessonId: lessonId,
                classId,
                status: "COMPLETED",
                startedAt: now,
                completedAt: now,
                reflection: reflection ?? null,
                toolSessionId: toolSessionId ?? null,
              },
              select: { id: true },
            });

            if (toolSessionId && requestToolType === "SPEECH_COACH") {
              const existingToolSession = await tx.lessonToolSession.findFirst({
                where: {
                  lessonProgressId: lessonProgress.id,
                  toolType: "SPEECH_COACH",
                  speechSessionId: toolSessionId,
                },
                orderBy: { createdAt: "desc" },
                select: { id: true },
              });

              if (existingToolSession) {
                await tx.lessonToolSession.update({
                  where: { id: existingToolSession.id },
                  data: {
                    status: "COMPLETED",
                    score: safeScore,
                    completedAt: now,
                  },
                });
              } else {
                await tx.lessonToolSession.create({
                  data: {
                    lessonProgressId: lessonProgress.id,
                    toolType: "SPEECH_COACH",
                    speechSessionId: toolSessionId,
                    status: "COMPLETED",
                    score: safeScore,
                    completedAt: now,
                  },
                });
              }
            }

            if (interviewCompletion) {
              const existingToolSession = await tx.lessonToolSession.findFirst({
                where: {
                  lessonProgressId: lessonProgress.id,
                  toolType: "AI_INTERVIEW",
                  interviewSessionId: interviewCompletion.id,
                },
                orderBy: { createdAt: "desc" },
                select: { id: true },
              });

              const payload = {
                lessonProgressId: lessonProgress.id,
                toolType: "AI_INTERVIEW" as const,
                interviewSessionId: interviewCompletion.id,
                score: interviewScore,
                completedAt: now,
                status: "COMPLETED" as const,
              };

              if (existingToolSession) {
                await tx.lessonToolSession.update({
                  where: { id: existingToolSession.id },
                  data: payload,
                });
              } else {
                await tx.lessonToolSession.create({
                  data: payload,
                });
              }
            }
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
        const baseMs = 50;
        const jitter = Math.floor(Math.random() * 10);
        await wait(baseMs * 2 ** attempt + jitter);
      }
    }

    const [lessonTitleRow, clsRow, studentRow] = await Promise.all([
      prisma.classCurriculumLesson.findFirst({
        where: {
          id: lessonId,
          classWeek: {
            classUnit: { classCurriculum: { classId } },
          },
        },
        select: { title: true },
      }),
      prisma.class.findUnique({
        where: { id: classId },
        select: { name: true, teacherId: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true },
      }),
    ]);

    if (clsRow?.teacherId) {
      const studentLabel =
        studentRow?.name?.trim() ||
        studentRow?.email ||
        "A student";
      void notifyTeacherLessonCompleted({
        teacherId: clsRow.teacherId,
        classId,
        className: clsRow.name,
        lessonTitle: lessonTitleRow?.title ?? "Lesson",
        studentLabel,
      });
    }

    const data: LessonCompleteResponse = {
      status: "COMPLETED",
      completedAt: now.toISOString(),
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to complete lesson.",
      logTag: "[curriculum/classes/lessons/complete][POST]",
    });
  }
}
