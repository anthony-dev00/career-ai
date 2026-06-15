import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { logger } from "@/lib/logger";

type Params = { params: Promise<{ classId: string; weekId: string }> };

/**
 * Update the `dueDate` for a specific curriculum week within a class.
 *
 * @param params - A promise that resolves to an object with `classId` and `weekId` identifying the target class and week.
 * @returns A JSON response containing either:
 * - `data`: an object with `weekId`, `weekNumber`, `title`, and `dueDate` (ISO string or `null`) on success, or
 * - `error`: an object with an error message for failure cases.
 */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const auth = await validateClassAccess(userId, organizationId, undefined);
    if (!auth.authorized) return auth.response;

    const { classId, weekId } = await params;

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: {
        id: true,
        organizationId: true,
        teacherId: true,
        isActive: true,
      },
    });

    if (!cls || !cls.isActive || cls.organizationId !== organizationId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && cls.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const week = await prisma.classCurriculumWeek.findFirst({
      where: {
        id: weekId,
        classUnit: { classCurriculum: { classId } },
      },
      select: { id: true },
    });

    if (!week) {
      return NextResponse.json({ error: "Week not found" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    if (!body || typeof body !== "object" || !("dueDate" in body)) {
      return NextResponse.json(
        { error: "dueDate (ISO string or null) is required" },
        { status: 400 },
      );
    }

    const raw = (body as { dueDate: unknown }).dueDate;
    let dueDate: Date | null = null;
    if (raw !== null) {
      if (typeof raw !== "string") {
        return NextResponse.json({ error: "dueDate must be string or null" }, { status: 400 });
      }
      const ms = Date.parse(raw);
      if (Number.isNaN(ms)) {
        return NextResponse.json({ error: "Invalid dueDate" }, { status: 400 });
      }
      dueDate = new Date(ms);
    }

    const updated = await prisma.classCurriculumWeek.update({
      where: { id: weekId },
      data: { dueDate },
      select: {
        id: true,
        dueDate: true,
        weekNumber: true,
        title: true,
      },
    });

    return NextResponse.json({
      data: {
        weekId: updated.id,
        weekNumber: updated.weekNumber,
        title: updated.title,
        dueDate: updated.dueDate?.toISOString() ?? null,
      },
    });
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : String(error) },
      "[PATCH /curriculum/classes/[classId]/weeks/[weekId]/schedule] failed",
    );
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
