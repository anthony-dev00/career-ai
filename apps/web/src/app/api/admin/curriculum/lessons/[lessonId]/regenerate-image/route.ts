import { NextRequest } from "next/server";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { handleImageRegenerate } from "@/lib/curriculum/image-regenerate-handler";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ lessonId: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_MANAGE);
    const { lessonId } = await params;

    const lesson = await prisma.curriculumLesson.findUnique({
      where: { id: lessonId },
      select: { id: true, archivedAt: true },
    });

    if (!lesson || lesson.archivedAt) {
      return Response.json({ error: "Lesson not found" }, { status: 404 });
    }

    return handleImageRegenerate(req, `template-${lessonId}`);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to regenerate image.",
      logTag: "[admin/curriculum/lessons/regenerate-image][POST]",
    });
  }
}
