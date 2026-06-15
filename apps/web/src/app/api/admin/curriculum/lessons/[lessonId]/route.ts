import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  appendPlateUpdate,
  createDocWithInitialPlate,
} from "@thorneai/db";
import { validatePlateTree } from "@thorneai/plate-validator";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getLessonPlateForRead } from "@/lib/curriculum/lesson-reader";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  title: z.string().min(1).optional(),
  objective: z.string().nullable().optional(),
  instructionContent: z.array(z.unknown()).nullable().optional(),
  reflectionPrompt: z.string().nullable().optional(),
  vocabulary: z.array(z.string()).optional(),
  attribution: z
    .object({
      kind: z
        .enum(["HUMAN", "AI_INLINE", "AI_ELEMENT", "AI_WHOLESALE"])
        .optional(),
      summary: z.string().max(2000).optional(),
    })
    .optional(),
});

type Params = { params: Promise<{ lessonId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { adminId } = await requireAdminPermission(
      PERMISSIONS.CURRICULUM_MANAGE,
    );
    const { lessonId } = await params;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body" },
        { status: 400 },
      );
    }

    const parsed = patchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const updates = parsed.data;
    const hasUpdate = Object.values(updates).some((v) => v !== undefined);
    if (!hasUpdate) {
      return NextResponse.json(
        { error: "No updatable fields provided." },
        { status: 400 },
      );
    }

    if (
      updates.instructionContent !== undefined &&
      updates.instructionContent !== null
    ) {
      const validation = validatePlateTree(updates.instructionContent);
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
            lessonId,
            errorCount: validation.errors.length,
            firstErrors: validation.errors.slice(0, 5),
          },
          "[plate-validator:shadow] admin lesson PATCH produced invalid tree",
        );
      }
    }

    const existing = await prisma.curriculumLesson.findUnique({
      where: { id: lessonId },
      select: { id: true, archivedAt: true, docId: true },
    });

    if (!existing || existing.archivedAt) {
      return NextResponse.json(
        { error: "Lesson not found" },
        { status: 404 },
      );
    }

    const updated = await prisma.curriculumLesson.update({
      where: { id: lessonId },
      data: {
        isEdited: true,
        ...(updates.title !== undefined && { title: updates.title }),
        ...(updates.objective !== undefined && { objective: updates.objective }),
        ...(updates.reflectionPrompt !== undefined && {
          reflectionPrompt: updates.reflectionPrompt,
        }),
        ...(updates.vocabulary !== undefined && {
          vocabulary: updates.vocabulary,
        }),
      },
      select: {
        id: true,
        title: true,
        objective: true,
        reflectionPrompt: true,
        vocabulary: true,
      },
    });

    // Route Plate content updates through the doc service.
    if (
      updates.instructionContent !== undefined &&
      updates.instructionContent !== null
    ) {
      let docId = existing.docId;
      if (!docId) {
        const doc = await createDocWithInitialPlate({
          scope: "MASTER",
          targetType: "lesson",
          targetId: lessonId,
          authorId: adminId,
          plate: updates.instructionContent,
        });
        docId = doc.id;
        await prisma.curriculumLesson.update({
          where: { id: lessonId },
          data: { docId },
        });
      } else {
        await appendPlateUpdate({
          docId,
          plate: updates.instructionContent,
          kind: updates.attribution?.kind ?? "HUMAN",
          authorId: adminId,
          summary: updates.attribution?.summary ?? "admin edit",
        });
      }
    }

    const plateResult = await getLessonPlateForRead({ lessonId });

    return NextResponse.json(
      {
        data: {
          ...updated,
          instructionContent: plateResult?.plate ?? [],
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update lesson.",
      logTag: "[admin/curriculum/lessons][PATCH]",
    });
  }
}
