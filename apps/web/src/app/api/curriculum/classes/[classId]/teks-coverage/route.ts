import { NextRequest, NextResponse } from "next/server";

import {
  buildTeksCoverageFromStructure,
  type ClassTeksCoverageApiData,
} from "@/lib/curriculum/teks-coverage";
import { parseReportDateRange } from "@/lib/curriculum/manage-reports-api";
import { normalizeTeksChapterPrefix } from "@/lib/curriculum/teks-reference";
import { requireTeacherClassAccess } from "@/lib/curriculum/teacher-class-access";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string }> };

/**
 * Provide TEKS coverage information for a teacher's class, optionally filtered by unit or reference TEKS chapter/grade.
 *
 * Loads the class curriculum and enrolled students, computes lesson completion by student, optionally loads reference TEKS standards filtered by chapter prefix and grade level, and returns aggregated TEKS coverage plus unit options and applied reference metadata.
 *
 * @param req - The incoming Next.js request; may include query parameters `unitId`, `referenceChapter`, `referenceGradeLevel`, and optional `from`/`to` (ISO dates, both required if either is set) to count only lesson completions whose `completedAt` falls in that range.
 * @param params - Route parameters object; must include `classId`.
 * @returns On success, an object with a `data` property containing ClassTeksCoverageApiData. If the class has no curriculum, a JSON error object is returned with HTTP 404. On other failures, an error response is produced via the API error handler.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const auth = await requireTeacherClassAccess(
      userId,
      session?.user?.organizationId,
      (await params).classId,
    );
    if (!auth.ok) return auth.response;

    const { classId } = auth.data;
    const { searchParams } = req.nextUrl;
    const unitIdFilter = searchParams.get("unitId");
    const referenceChapterRaw = searchParams.get("referenceChapter")?.trim() ?? "";
    const referenceGradeLevel = searchParams.get("referenceGradeLevel")?.trim() ?? "";

    const activityRange = parseReportDateRange(
      searchParams.get("from"),
      searchParams.get("to"),
    );
    if (!activityRange.ok) return activityRange.response;

    const normalizedChapter = referenceChapterRaw
      ? normalizeTeksChapterPrefix(referenceChapterRaw)
      : "";

    const classCurriculum = await prisma.classCurriculum.findUnique({
      where: { classId },
      select: {
        units: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            weeks: {
              orderBy: { order: "asc" },
              select: {
                weekNumber: true,
                lessons: {
                  orderBy: { order: "asc" },
                  select: {
                    id: true,
                    title: true,
                    teksCode: true,
                    teksStandard: {
                      select: {
                        code: true,
                        description: true,
                        chapter: true,
                        section: true,
                        gradeLevel: true,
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

    if (!classCurriculum) {
      return NextResponse.json(
        { error: "No curriculum found for this class" },
        { status: 404 },
      );
    }

    const unitOptions = classCurriculum.units.map((u) => ({
      id: u.id,
      name: u.name,
    }));

    const unitsForBuild = unitIdFilter
      ? classCurriculum.units.filter((u) => u.id === unitIdFilter)
      : classCurriculum.units;

    const enrollments = await prisma.classEnrollment.findMany({
      where: { classId, isActive: true },
      select: { studentId: true },
    });
    const studentIds = enrollments.map((e) => e.studentId);

    const lessonIds = unitsForBuild.flatMap((u) =>
      u.weeks.flatMap((w) => w.lessons.map((l) => l.id)),
    );

    const progressWhere = {
      classId,
      userId: { in: studentIds },
      classLessonId: { in: lessonIds },
      status: "COMPLETED" as const,
      ...(activityRange.from && activityRange.to
        ? {
            completedAt: {
              gte: activityRange.from,
              lte: activityRange.to,
            },
          }
        : {}),
    };

    const progressRows =
      lessonIds.length > 0 && studentIds.length > 0
        ? await prisma.studentLessonProgress.findMany({
            where: progressWhere,
            select: { userId: true, classLessonId: true },
          })
        : [];

    const completedByUser = new Map<string, Set<string>>();
    for (const row of progressRows) {
      const s = completedByUser.get(row.userId) ?? new Set<string>();
      s.add(row.classLessonId);
      completedByUser.set(row.userId, s);
    }

    const referenceStandards =
      normalizedChapter.length > 0
        ? await prisma.teksStandard.findMany({
            where: {
              chapter: { startsWith: normalizedChapter },
              ...(referenceGradeLevel
                ? { gradeLevel: referenceGradeLevel }
                : {}),
            },
            select: {
              code: true,
              description: true,
              chapter: true,
              section: true,
            },
            take: 5000,
          })
        : [];

    const base = buildTeksCoverageFromStructure(
      unitsForBuild,
      completedByUser,
      referenceStandards,
    );

    const data: ClassTeksCoverageApiData = {
      ...base,
      unitOptions,
      referenceChapterNormalized:
        normalizedChapter.length > 0 ? normalizedChapter : null,
      referenceGradeLevelApplied:
        referenceGradeLevel.length > 0 ? referenceGradeLevel : null,
      lessonActivityFrom: activityRange.from
        ? activityRange.from.toISOString()
        : null,
      lessonActivityTo: activityRange.to
        ? activityRange.to.toISOString()
        : null,
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load TEKS coverage.",
      logTag: "[curriculum/classes/teks-coverage][GET]",
    });
  }
}
