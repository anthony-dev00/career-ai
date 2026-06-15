import { NextRequest, NextResponse } from "next/server";

import { validateClassAccess } from "@/lib/curriculum/helpers";
import {
  buildTemplateTeksAlignmentFromStructure,
  type TemplateTeksAlignmentApiData,
} from "@/lib/curriculum/teks-coverage";
import { normalizeTeksChapterPrefix } from "@/lib/curriculum/teks-reference";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * Produce lesson-level TEKS alignment for a published curriculum template (preview before class assignment).
 *
 * Builds alignment using each lesson's `teksCode` / `teksStandardId` and optional reference standards filtered by chapter and grade level.
 *
 * @param req - NextRequest containing optional query parameters:
 *   - `unitId` (string): limit results to a single unit
 *   - `referenceChapter` (string): chapter prefix to filter reference TEKS standards (normalized before use)
 *   - `referenceGradeLevel` (string): grade level to further filter reference standards
 * @param params - Route params promise resolving to `{ id: string }` (the template id)
 * @returns A JSON payload `{ data }` where `data` includes `templateId`, `templateName`, lesson-level alignment results, `unitOptions`, `referenceChapterNormalized` (string or `null`), and `referenceGradeLevelApplied` (string or `null`). Returns a 404 JSON `{ error: "Template not found" }` when the template is missing.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const access = await validateClassAccess(userId, organizationId, undefined, [
      "ORG_ADMIN",
      "TEACHER",
    ]);
    if (!access.authorized) {
      return access.response;
    }

    const templateId = (await params).id;
    const unitIdFilter = req.nextUrl.searchParams.get("unitId");
    const referenceChapterRaw =
      req.nextUrl.searchParams.get("referenceChapter")?.trim() ?? "";
    const referenceGradeLevel =
      req.nextUrl.searchParams.get("referenceGradeLevel")?.trim() ?? "";

    const normalizedChapter = referenceChapterRaw
      ? normalizeTeksChapterPrefix(referenceChapterRaw)
      : "";

    const template = await prisma.curriculumTemplate.findFirst({
      where: { id: templateId, isPublished: true },
      select: {
        id: true,
        name: true,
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

    if (!template) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    const unitOptions = template.units.map((u) => ({ id: u.id, name: u.name }));

    const unitsForBuild = unitIdFilter
      ? template.units.filter((u) => u.id === unitIdFilter)
      : template.units;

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

    const alignment = buildTemplateTeksAlignmentFromStructure(
      unitsForBuild,
      referenceStandards,
    );

    const data: TemplateTeksAlignmentApiData & {
      templateId: string;
      templateName: string;
    } = {
      templateId: template.id,
      templateName: template.name,
      ...alignment,
      unitOptions,
      referenceChapterNormalized:
        normalizedChapter.length > 0 ? normalizedChapter : null,
      referenceGradeLevelApplied:
        referenceGradeLevel.length > 0 ? referenceGradeLevel : null,
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load TEKS alignment.",
      logTag: "[curriculum/templates/teks-alignment][GET]",
    });
  }
}
