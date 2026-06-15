import { NextRequest, NextResponse } from "next/server";

import { validateClassAccess } from "@/lib/curriculum/helpers";
import { getLessonPlateForRead } from "@/lib/curriculum/lesson-reader";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { logger } from "@/lib/logger";
import {
  parseSyncScope,
  resolveDownstreamDocId,
} from "@/lib/curriculum/sync-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; id: string }> };

/**
 * Reset-to-upstream for a lesson doc.
 *
 * Takes `?scope=class|org` (default `class`). The caller's editor
 * already knows which layer they're editing; this just honors that
 * choice so a user who is both teacher AND org admin can reset either
 * layer unambiguously.
 *
 *   - scope=class → drops the CLASS doc (cascades updates / snapshots /
 *     versions / branches) and unsets `classCurriculumLesson.docId`.
 *     Reads fall back to ORG overlay (if any) or MASTER. Requires the
 *     caller to be the class teacher.
 *   - scope=org → drops the ORG overlay for (org, sourceLesson).
 *     Classes reading through that overlay fall back to MASTER. Classes
 *     with their own CLASS doc are unaffected (they shadow the overlay).
 *     Requires ORG_ADMIN role.
 *
 * On success returns `{ ok: true, scope, fallbackSource, fallbackPlate }`
 * where the fallback fields describe what reads will now resolve to
 * (the layer below the one that was just deleted).
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) return auth.response;

    const { classId, id: lessonId } = await params;

    const [cls, lesson] = await Promise.all([
      prisma.class.findUnique({
        where: { id: classId },
        select: { organizationId: true, teacherId: true, isActive: true },
      }),
      prisma.classCurriculumLesson.findFirst({
        where: {
          id: lessonId,
          classWeek: { classUnit: { classCurriculum: { classId } } },
        },
        select: { id: true, docId: true, sourceLessonId: true },
      }),
    ]);

    if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const isTeacher = cls.teacherId === userId;
    const isOrgAdmin = auth.role === "ORG_ADMIN";
    if (!isTeacher && !isOrgAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    const rawScope = new URL(req.url).searchParams.get("scope");
    const scope = parseSyncScope(rawScope);
    if (scope === null) {
      return NextResponse.json(
        { error: "Invalid scope — must be 'class' or 'org'." },
        { status: 400 },
      );
    }
    if (scope === "org" && !isOrgAdmin) {
      return NextResponse.json(
        { error: "Org-scoped reset requires ORG_ADMIN role." },
        { status: 403 },
      );
    }
    if (scope === "class" && !isTeacher) {
      return NextResponse.json(
        { error: "Class-scoped reset requires the class teacher." },
        { status: 403 },
      );
    }

    const targetDocId = await resolveDownstreamDocId({
      scope,
      classLessonDocId: lesson.docId,
      sourceLessonId: lesson.sourceLessonId,
      organizationId: organizationId ?? null,
    });
    if (!targetDocId) {
      return NextResponse.json(
        {
          error:
            scope === "class"
              ? "Nothing to reset — no class-level edits exist."
              : "Nothing to reset — no organization overlay exists.",
        },
        { status: 409 },
      );
    }

    // Wrap both deletes in a single transaction so we never end up with
    // `ClassCurriculumLesson.docId` pointing at a deleted doc. (Only
    // the class-scope path actually unsets `docId` — org path has no
    // corresponding pointer — but keeping both in tx for consistency.)
    await prisma.$transaction(async (tx) => {
      if (scope === "class" && lesson.docId) {
        await tx.classCurriculumLesson.update({
          where: { id: lessonId },
          data: { docId: null },
        });
      }
      await tx.curriculumDoc.delete({ where: { id: targetDocId } });
    });

    const plateResult = await getLessonPlateForRead({ lessonId, classId });
    logger.info(
      {
        userId,
        classId,
        lessonId,
        scope,
        deletedDocId: targetDocId,
        fallbackSource: plateResult?.source ?? null,
      },
      "[curriculum:lesson-reset]",
    );

    return NextResponse.json({
      ok: true,
      scope,
      // After reset, reads fall through to whichever lower layer has a
      // doc. The client uses this to refresh its editor content without
      // a second round-trip.
      fallbackPlate: plateResult?.plate ?? null,
      fallbackSource: plateResult?.source ?? null,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to reset lesson.",
      logTag: "[curriculum/classes/lessons/reset][POST]",
    });
  }
}
