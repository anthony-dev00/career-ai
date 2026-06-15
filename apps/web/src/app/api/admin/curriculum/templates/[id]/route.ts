import { NextRequest, NextResponse } from "next/server";

import type { CurriculumTemplateDetail } from "@/lib/curriculum/types";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_VIEW);

    const { id } = await params;

    const template = await prisma.curriculumTemplate.findFirst({
      where: { id, isPublished: true },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        modelType: true,
        totalWeeks: true,
        units: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            description: true,
            order: true,
            toolType: true,
            teksCode: true,
            teksDescription: true,
            _count: {
              select: { weeks: true },
            },
          },
        },
      },
    });

    if (!template) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    const data: CurriculumTemplateDetail = {
      id: template.id,
      name: template.name,
      slug: template.slug,
      description: template.description,
      modelType: template.modelType,
      totalWeeks: template.totalWeeks,
      units: template.units.map((unit) => ({
        id: unit.id,
        name: unit.name,
        description: unit.description,
        order: unit.order,
        toolType: unit.toolType,
        teksCode: unit.teksCode,
        teksDescription: unit.teksDescription,
        weekCount: unit._count.weeks,
        isUnlocked: true,
        completionPercent: 0,
      })),
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Internal server error",
      logTag: "[admin/curriculum/templates][GET:id]",
    });
  }
}

/**
 * PATCH /api/admin/curriculum/templates/[id]
 * Toggle isPublished on a CurriculumTemplate.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_PUBLISH);

    const { id } = await params;

    const body = (await req.json()) as { isPublished?: boolean };
    if (typeof body.isPublished !== "boolean") {
      return NextResponse.json(
        { error: "isPublished (boolean) is required" },
        { status: 400 },
      );
    }

    const updated = await prisma.curriculumTemplate.update({
      where: { id },
      data: { isPublished: body.isPublished },
      select: { id: true, slug: true, isPublished: true },
    });

    return NextResponse.json({ data: updated });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to update template",
      logTag: "[admin/curriculum/templates][PATCH:id]",
    });
  }
}
