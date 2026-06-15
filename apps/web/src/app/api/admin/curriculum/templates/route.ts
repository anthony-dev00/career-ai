import { NextResponse } from "next/server";

import type { CurriculumTemplateListItem } from "@/lib/curriculum/types";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";

export async function GET() {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_VIEW);

    const templates = await prisma.curriculumTemplate.findMany({
      where: { isPublished: true },
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        modelType: true,
        totalWeeks: true,
        _count: {
          select: {
            units: true,
          },
        },
      },
    });

    const data: CurriculumTemplateListItem[] = templates.map((template) => ({
      id: template.id,
      name: template.name,
      slug: template.slug,
      description: template.description,
      modelType: template.modelType,
      totalWeeks: template.totalWeeks,
      unitCount: template._count.units,
    }));

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Internal server error",
      logTag: "[admin/curriculum/templates][GET]",
    });
  }
}
