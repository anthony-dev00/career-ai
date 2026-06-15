import { NextRequest, NextResponse } from "next/server";

import { validateClassAccess } from "@/lib/curriculum/helpers";
import { handleImageRegenerate } from "@/lib/curriculum/image-regenerate-handler";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; id: string }> };

export async function POST(req: NextRequest, { params }: Params) {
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

    const lesson = await prisma.classCurriculumLesson.findFirst({
      where: {
        id: lessonId,
        classWeek: { classUnit: { classCurriculum: { classId } } },
      },
      select: { id: true },
    });

    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    return handleImageRegenerate(req, `class-${classId}-lesson-${lessonId}`);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to regenerate image.",
      logTag: "[curriculum/classes/lessons/regenerate-image][POST]",
    });
  }
}
