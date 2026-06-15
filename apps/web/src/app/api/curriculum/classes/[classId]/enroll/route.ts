import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@thorneai/db";

import {
  cloneTemplateToClass,
  cloneTemplateToClassErrorCodes,
  isCloneTemplateToClassError,
} from "@/lib/curriculum/clone";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import type { EnrollResponse } from "@/lib/curriculum/types";
import { enrollRequestSchema } from "@/lib/curriculum/validation";
import { getUser } from "@/utils/auth";

type Params = { params: Promise<{ classId: string }> };

export async function POST(
  req: NextRequest,
  { params }: Params,
) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId } = await params;
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body" },
        { status: 400 },
      );
    }

    const parsed = enrollRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const targetClass = await prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true, teacherId: true, isActive: true },
    });

    if (
      !targetClass ||
      targetClass.organizationId !== organizationId ||
      !targetClass.isActive
    ) {
      return NextResponse.json({ error: "Class not found." }, { status: 404 });
    }

    if (auth.role === "TEACHER" && targetClass.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const template = await prisma.curriculumTemplate.findFirst({
      where: {
        id: parsed.data.templateId,
        isPublished: true,
      },
      select: { id: true },
    });

    if (!template) {
      return NextResponse.json(
        { error: "Curriculum template not found." },
        { status: 404 },
      );
    }

    // Clone first — if it fails, no partial state is left behind.
    // cloneTemplateToClass uses grade as a parameter for filtering, not from
    // the class row, so the grade update can safely happen after.
    const cloned = await cloneTemplateToClass(
      template.id,
      classId,
      parsed.data.grade,
    );

    // Persist the grade on the class so downstream queries can scope
    // lessons/assessments without re-reading the template.
    if (parsed.data.grade != null) {
      await prisma.class.update({
        where: { id: classId },
        data: { grade: parsed.data.grade },
      });
    }

    const data: EnrollResponse = {
      classCurriculumId: cloned.classCurriculumId,
      templateId: template.id,
    };

    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = (error.meta as { target?: unknown } | undefined)?.target;
      const targetFields = Array.isArray(target) ? target : [target];
      const isClassCurriculumUniqueViolation = targetFields.some(
        (field) =>
          field === "classCurriculum.classId" ||
          field === "classId" ||
          field === "classCurriculum_classId_key",
      );

      if (isClassCurriculumUniqueViolation) {
        return NextResponse.json(
          { error: "This class already has an assigned curriculum." },
          { status: 409 },
        );
      }
    }

    if (isCloneTemplateToClassError(error)) {
      if (error.code === cloneTemplateToClassErrorCodes.classNotFound) {
        return NextResponse.json({ error: "Class not found." }, { status: 404 });
      }

      if (error.code === cloneTemplateToClassErrorCodes.templateNotFound) {
        return NextResponse.json(
          { error: "Curriculum template not found." },
          { status: 404 },
        );
      }

      if (
        error.code ===
        cloneTemplateToClassErrorCodes.classCurriculumAlreadyExists
      ) {
        return NextResponse.json(
          { error: "This class already has an assigned curriculum." },
          { status: 409 },
        );
      }
    }

    return apiErrorResponse(error, {
      fallbackMessage: "Failed to enroll class curriculum.",
      logTag: "[POST /curriculum/classes/[classId]/enroll]",
    });
  }
}
