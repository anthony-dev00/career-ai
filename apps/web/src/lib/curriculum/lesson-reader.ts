/**
 * Lesson read router — post Plan 6 (single source of truth).
 *
 * CurriculumDoc is the only storage for lesson Plate content. The legacy
 * `instructionContent` column has been dropped. This helper resolves the
 * appropriate doc for a lesson and materializes it.
 *
 * Resolution order for a class lesson:
 *   1. If the ClassCurriculumLesson has a docId (teacher has forked), use it.
 *   2. Else fall back to the ORG overlay doc for this (org, sourceLesson)
 *      if one exists (set when an org admin has edited).
 *   3. Else fall back to the source CurriculumLesson's docId (master).
 *   4. Else return null — no Plate content has been generated yet.
 */
import { isDocStale, materializeDoc } from "@thorneai/db";

import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { buildOrgLessonDocTargetId } from "@/lib/curriculum/doc-targets";

export type LessonPlate = unknown[];

export interface ReadLessonParams {
  lessonId: string;
  classId?: string;
}

export interface ReadLessonResult {
  plate: LessonPlate;
  docId: string;
  source: "class" | "org" | "master";
  /** True when this doc has a recorded parent and the parent's current
   *  state vector differs from what the child last synced from.
   *  `false` for root docs (no parent), for freshly synced docs, and
   *  when lineage tracking data is missing. */
  upstreamHasChanges: boolean;
}

export async function getLessonPlateForRead(
  params: ReadLessonParams,
): Promise<ReadLessonResult | null> {
  const { lessonId, classId } = params;

  if (classId) {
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
        docId: true,
        sourceLessonId: true,
        classWeek: {
          select: {
            classUnit: {
              select: {
                classCurriculum: {
                  select: {
                    class: {
                      select: {
                        organizationId: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!classLesson) return null;

    if (classLesson.docId) {
      try {
        const plate = await materializeDoc(classLesson.docId);
        const staleness = await isDocStale(classLesson.docId);
        return {
          plate: plate as LessonPlate,
          docId: classLesson.docId,
          source: "class",
          upstreamHasChanges: staleness?.stale ?? false,
        };
      } catch (err) {
        logger.error(
          { lessonId, docId: classLesson.docId, err },
          "[lesson-reader] class doc materialize failed",
        );
      }
    }

    const organizationId =
      classLesson.classWeek.classUnit.classCurriculum.class.organizationId;

    if (organizationId && classLesson.sourceLessonId) {
      const orgDocTargetId = buildOrgLessonDocTargetId(
        organizationId,
        classLesson.sourceLessonId,
      );
      const orgDoc = await prisma.curriculumDoc.findFirst({
        where: {
          scope: "ORG",
          targetType: "lesson",
          targetId: orgDocTargetId,
        },
        select: { id: true },
      });
      if (orgDoc?.id) {
        try {
          const plate = await materializeDoc(orgDoc.id);
          const staleness = await isDocStale(orgDoc.id);
          return {
            plate: plate as LessonPlate,
            docId: orgDoc.id,
            source: "org",
            upstreamHasChanges: staleness?.stale ?? false,
          };
        } catch (err) {
          logger.error(
            { lessonId, organizationId, orgDocId: orgDoc.id, err },
            "[lesson-reader] org doc materialize failed",
          );
        }
      }
    }

    if (classLesson.sourceLessonId) {
      const master = await prisma.curriculumLesson.findUnique({
        where: { id: classLesson.sourceLessonId },
        select: { docId: true },
      });
      if (master?.docId) {
        try {
          const plate = await materializeDoc(master.docId);
          return {
            plate: plate as LessonPlate,
            docId: master.docId,
            source: "master",
            upstreamHasChanges: false,
          };
        } catch (err) {
          logger.error(
            { lessonId, masterDocId: master.docId, err },
            "[lesson-reader] master doc materialize failed",
          );
        }
      }
    }

    return null;
  }

  const masterLesson = await prisma.curriculumLesson.findUnique({
    where: { id: lessonId },
    select: { docId: true },
  });
  if (!masterLesson?.docId) return null;

  try {
    const plate = await materializeDoc(masterLesson.docId);
    return {
      plate: plate as LessonPlate,
      docId: masterLesson.docId,
      source: "master",
      upstreamHasChanges: false,
    };
  } catch (err) {
    logger.error(
      { lessonId, docId: masterLesson.docId, err },
      "[lesson-reader] master doc materialize failed",
    );
    return null;
  }
}
