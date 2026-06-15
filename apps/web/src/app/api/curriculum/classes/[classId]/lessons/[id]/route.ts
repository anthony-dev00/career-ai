import { NextRequest, NextResponse } from "next/server";

import type { CurriculumLessonDetail, ToolActivityConfig } from "@/lib/curriculum/types";
import { buildOrgLessonDocTargetId } from "@/lib/curriculum/doc-targets";
import { teacherEditLessonSchema } from "@/lib/curriculum/validation";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { logger } from "@/lib/logger";
import { validatePlateTree } from "@thorneai/plate-validator";
import {
  appendPlateUpdate,
  createDocWithInitialPlate,
  forkDoc,
} from "@thorneai/db";
import { getLessonPlateForRead } from "@/lib/curriculum/lesson-reader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, id: lessonId } = await params;

    // Verify the caller is a class member (enrolled student or the class teacher)
    const [enrollment, cls] = await Promise.all([
      prisma.classEnrollment.findUnique({
        where: { classId_studentId: { classId, studentId: userId } },
        select: { isActive: true },
      }),
      prisma.class.findUnique({
        where: { id: classId },
        select: { teacherId: true },
      }),
    ]);

    const isEnrolledStudent = enrollment?.isActive === true;
    const isTeacher = cls?.teacherId === userId;

    if (!isEnrolledStudent && !isTeacher) {
      return NextResponse.json(
        { error: "Not a member of this class" },
        { status: 403 },
      );
    }

    // Fetch the class-scoped lesson, scoped through ClassCurriculum → classId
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
      select: {
        id: true,
        title: true,
        objective: true,
        order: true,
        toolActivityConfig: true,
        reflectionPrompt: true,
        durationMinutes: true,
        vocabulary: true,
        teksCode: true,
        teksObjective: true,
        classWeekId: true,
      },
    });

    if (!classLesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    const plateResult = await getLessonPlateForRead({
      lessonId: classLesson.id,
      classId,
    });

    // Teachers have no StudentLessonProgress rows — always treat lessons as
    // accessible with no completion state rather than incorrectly showing locked.
    let isCompleted: boolean;
    let isUnlocked: boolean;

    if (isTeacher) {
      isCompleted = false;
      isUnlocked = true;
    } else {
      // Compute isCompleted
      const progressRecord = await prisma.studentLessonProgress.findUnique({
        where: { userId_classLessonId: { userId, classLessonId: lessonId } },
        select: { status: true },
      });
      isCompleted = progressRecord?.status === "COMPLETED";

      // Compute isUnlocked: first lesson in its week is always unlocked;
      // otherwise check that the previous lesson (order - 1) is completed.
      if (classLesson.order === 1) {
        isUnlocked = true;
      } else {
        const previousLesson = await prisma.classCurriculumLesson.findFirst({
          where: {
            classWeekId: classLesson.classWeekId,
            order: classLesson.order - 1,
          },
          select: { id: true },
        });

        if (!previousLesson) {
          isUnlocked = true;
        } else {
          const prevProgress = await prisma.studentLessonProgress.findUnique({
            where: {
              userId_classLessonId: {
                userId,
                classLessonId: previousLesson.id,
              },
            },
            select: { status: true },
          });
          isUnlocked = prevProgress?.status === "COMPLETED";
        }
      }
    }

    const data: CurriculumLessonDetail = {
      id: classLesson.id,
      title: classLesson.title,
      objective: classLesson.objective ?? null,
      order: classLesson.order,
      instructionContent: (plateResult?.plate ??
        []) as CurriculumLessonDetail["instructionContent"],
      toolActivityConfig:
        (classLesson.toolActivityConfig as ToolActivityConfig | null) ?? null,
      reflectionPrompt: classLesson.reflectionPrompt ?? null,
      durationMinutes: classLesson.durationMinutes,
      vocabulary: classLesson.vocabulary,
      teksCode: classLesson.teksCode ?? null,
      teksObjective: classLesson.teksObjective ?? null,
      isCompleted,
      isUnlocked,
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load lesson.",
      logTag: "[curriculum/classes/lessons][GET]",
    });
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId, id: lessonId } = await params;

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

    const parsed = teacherEditLessonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const {
      title,
      objective,
      instructionContent,
      reflectionPrompt,
      vocabulary,
      attribution,
    } = parsed.data;

    if (
      title === undefined &&
      objective === undefined &&
      instructionContent === undefined &&
      reflectionPrompt === undefined &&
      vocabulary === undefined
    ) {
      return NextResponse.json(
        {
          error:
            "No updatable fields provided. Provide at least one lesson field to update.",
        },
        { status: 400 },
      );
    }

    if (instructionContent !== undefined && instructionContent !== null) {
      const validation = validatePlateTree(instructionContent);
      if (!validation.ok) {
        const enforcing = process.env.PLATE_VALIDATOR_ENFORCING !== "off";
        if (enforcing) {
          return NextResponse.json(
            {
              error: "Invalid Plate tree",
              details: {
                errorCount: validation.errors.length,
                errors: validation.errors.slice(0, 5),
              },
            },
            { status: 422 },
          );
        }
        logger.warn(
          {
            classId,
            lessonId,
            errorCount: validation.errors.length,
            firstErrors: validation.errors.slice(0, 5),
          },
          "[plate-validator:shadow] class lesson PATCH produced invalid tree",
        );
      }
    }

    const lesson = await prisma.classCurriculumLesson.findFirst({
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

    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    const metadataPatch = {
      ...(title !== undefined && { title }),
      ...(objective !== undefined && { objective }),
      ...(reflectionPrompt !== undefined && { reflectionPrompt }),
      ...(vocabulary !== undefined && { vocabulary }),
    };

    const sourceLesson = await prisma.classCurriculumLesson.findUnique({
      where: { id: lessonId },
      select: { sourceLessonId: true },
    });

    if (!sourceLesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    if (auth.role === "ORG_ADMIN") {
      if (Object.keys(metadataPatch).length > 0) {
        await prisma.classCurriculumLesson.updateMany({
          where: {
            sourceLessonId: sourceLesson.sourceLessonId,
            classWeek: {
              classUnit: {
                classCurriculum: {
                  class: {
                    organizationId,
                  },
                },
              },
            },
          },
          data: metadataPatch,
        });
      }
    } else if (Object.keys(metadataPatch).length > 0) {
      await prisma.classCurriculumLesson.update({
        where: { id: lessonId },
        data: metadataPatch,
      });
    }

    const updated = await prisma.classCurriculumLesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        title: true,
        objective: true,
        order: true,
        toolActivityConfig: true,
        reflectionPrompt: true,
        durationMinutes: true,
        vocabulary: true,
        teksCode: true,
        teksObjective: true,
        docId: true,
        sourceLessonId: true,
      },
    });

    if (!updated) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    // If Plate content was edited, route the write through the doc service.
    // Lazy-fork from the master doc on first class-level edit; append
    // updates thereafter. This is the sole persistence path for lesson
    // Plate content after Plan 6.
    if (instructionContent !== undefined && instructionContent !== null) {
      let docId: string;

      if (
        auth.role === "ORG_ADMIN" &&
        organizationId &&
        updated.sourceLessonId
      ) {
        const orgTargetId = buildOrgLessonDocTargetId(
          organizationId,
          updated.sourceLessonId,
        );
        const existingOrgDoc = await prisma.curriculumDoc.findFirst({
          where: {
            scope: "ORG",
            targetType: "lesson",
            targetId: orgTargetId,
          },
          select: { id: true },
        });

        if (existingOrgDoc?.id) {
          docId = existingOrgDoc.id;
        } else {
          const master = await prisma.curriculumLesson.findUnique({
            where: { id: updated.sourceLessonId },
            select: { docId: true },
          });
          if (master?.docId) {
            const fork = await forkDoc({
              parentDocId: master.docId,
              scope: "ORG",
              targetType: "lesson",
              targetId: orgTargetId,
            });
            docId = fork.id;
          } else {
            const doc = await createDocWithInitialPlate({
              scope: "ORG",
              targetType: "lesson",
              targetId: orgTargetId,
              authorId: userId ?? undefined,
              plate: instructionContent,
            });
            docId = doc.id;
          }
        }
      } else if (updated.docId) {
        docId = updated.docId;
      } else if (updated.sourceLessonId) {
        // Teacher's first class-level edit. Prefer an existing ORG doc
        // as the fork parent so org-admin edits propagate down; only
        // fall back to MASTER when no ORG overlay exists for this
        // (org, sourceLesson) pair.
        let parentDocId: string | null = null;
        if (organizationId) {
          const orgTargetId = buildOrgLessonDocTargetId(
            organizationId,
            updated.sourceLessonId,
          );
          const orgDoc = await prisma.curriculumDoc.findFirst({
            where: {
              scope: "ORG",
              targetType: "lesson",
              targetId: orgTargetId,
            },
            select: { id: true },
          });
          if (orgDoc?.id) parentDocId = orgDoc.id;
        }
        if (!parentDocId) {
          const master = await prisma.curriculumLesson.findUnique({
            where: { id: updated.sourceLessonId },
            select: { docId: true },
          });
          if (master?.docId) parentDocId = master.docId;
        }
        if (parentDocId) {
          const fork = await forkDoc({
            parentDocId,
            scope: "CLASS",
            targetType: "lesson",
            targetId: lessonId,
          });
          docId = fork.id;
        } else {
          const doc = await createDocWithInitialPlate({
            scope: "CLASS",
            targetType: "lesson",
            targetId: lessonId,
            authorId: userId ?? undefined,
            plate: instructionContent,
          });
          docId = doc.id;
        }
        await prisma.classCurriculumLesson.update({
          where: { id: lessonId },
          data: { docId },
        });
      } else {
        const doc = await createDocWithInitialPlate({
          scope: "CLASS",
          targetType: "lesson",
          targetId: lessonId,
          authorId: userId ?? undefined,
          plate: instructionContent,
        });
        docId = doc.id;
        await prisma.classCurriculumLesson.update({
          where: { id: lessonId },
          data: { docId },
        });
      }

      // Forks seed initial state from the parent; a fresh write still needs
      // the update appended so the class-level edit is recorded in history.
      await appendPlateUpdate({
        docId,
        plate: instructionContent,
        kind: attribution?.kind ?? "HUMAN",
        authorId: userId ?? undefined,
        summary: attribution?.summary ?? "class edit",
      });
    }

    const plateResult = await getLessonPlateForRead({
      lessonId: updated.id,
      classId,
    });

    const data: CurriculumLessonDetail = {
      id: updated.id,
      title: updated.title,
      objective: updated.objective ?? null,
      order: updated.order,
      instructionContent: (plateResult?.plate ??
        []) as CurriculumLessonDetail["instructionContent"],
      toolActivityConfig:
        (updated.toolActivityConfig as ToolActivityConfig | null) ?? null,
      reflectionPrompt: updated.reflectionPrompt ?? null,
      durationMinutes: updated.durationMinutes,
      vocabulary: updated.vocabulary,
      teksCode: updated.teksCode ?? null,
      teksObjective: updated.teksObjective ?? null,
      isCompleted: false,
      isUnlocked: true,
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update lesson.",
      logTag: "[curriculum/classes/lessons][PATCH]",
    });
  }
}
