import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@thorneai/db";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { workspaceUpdateSchema } from "@/lib/curriculum/workspace-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; id: string }> };

const WORKSPACE_SELECT = {
  journalContent: true,
  activityJournals: true,
  assessmentResponses: true,
  goalPlanData: true,
  activitySteps: true,
  careerSearchHistory: true,
  financialPlanData: true,
  updatedAt: true,
} as const;

// ─── GET: student loads own workspace ───────────────────────────────────────
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, id: lessonId } = await params;

    const enrollment = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { isActive: true },
    });

    if (!enrollment?.isActive) {
      return NextResponse.json(
        { error: "Not enrolled in this class" },
        { status: 403 },
      );
    }

    const progress = await prisma.studentLessonProgress.findUnique({
      where: { userId_classLessonId: { userId, classLessonId: lessonId } },
      select: { id: true },
    });

    if (!progress) {
      // No progress record yet — return null (widget renders in empty state)
      return NextResponse.json({ data: null }, { status: 200 });
    }

    const workspace = await prisma.studentLessonWorkspace.findUnique({
      where: { lessonProgressId: progress.id },
      select: WORKSPACE_SELECT,
    });

    return NextResponse.json({ data: workspace ?? null }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load workspace.",
      logTag: "[curriculum/workspace][GET]",
    });
  }
}

// ─── PUT: student upserts own workspace (partial field merge) ────────────────
export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, id: lessonId } = await params;

    // Teachers do not have personal workspaces — students only
    const enrollment = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { isActive: true },
    });

    if (!enrollment?.isActive) {
      return NextResponse.json(
        { error: "Not enrolled in this class" },
        { status: 403 },
      );
    }

    // Cap the body size before we let Next parse it. The workspace
    // route writes into seven JSON columns (journal, activityJournals,
    // assessmentResponses, goalPlanData, activitySteps,
    // careerSearchHistory, financialPlanData) — a buggy or abusive
    // client could otherwise post multi-MB Plate blobs and force a JSON
    // parse + Prisma TOAST write per request. 1 MiB is a generous
    // ceiling for the largest realistic Plate journal.
    const MAX_BODY_BYTES = 1 * 1024 * 1024;
    const contentLengthHeader = req.headers.get("content-length");
    if (contentLengthHeader) {
      const claimed = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(claimed) && claimed > MAX_BODY_BYTES) {
        return NextResponse.json(
          { error: "Request body too large" },
          { status: 413 },
        );
      }
    }
    // Read as text first so we can also enforce the cap when the client
    // sends no Content-Length header (e.g. chunked transfer encoding).
    let raw: string;
    try {
      raw = await req.text();
    } catch {
      return NextResponse.json(
        { error: "Could not read request body" },
        { status: 400 },
      );
    }
    if (raw.length > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Request body too large" },
        { status: 413 },
      );
    }
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body" },
        { status: 400 },
      );
    }

    const parsed = workspaceUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    // Verify the lesson belongs to this class before writing
    const classLesson = await prisma.classCurriculumLesson.findFirst({
      where: {
        id: lessonId,
        classWeek: { classUnit: { classCurriculum: { classId } } },
      },
      select: { id: true },
    });

    if (!classLesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    // Ensure a progress record exists — first PUT auto-starts the lesson.
    // Concurrent PUTs (or tool-session + workspace) can race on create → P2002; recover by loading the row.
    const progressWhere = {
      userId_classLessonId: { userId, classLessonId: lessonId },
    } as const;
    let progress: { id: string };
    try {
      progress = await prisma.studentLessonProgress.upsert({
        where: progressWhere,
        create: {
          userId,
          classId,
          classLessonId: lessonId,
          status: "IN_PROGRESS",
          startedAt: new Date(),
        },
        update: {},
        select: { id: true },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      ) {
        const existing = await prisma.studentLessonProgress.findUnique({
          where: progressWhere,
          select: { id: true },
        });
        if (!existing) throw e;
        progress = existing;
      } else {
        throw e;
      }
    }

    // Build partial update — only include fields explicitly provided in body
    const { data } = parsed;
    const fields: Record<string, Prisma.InputJsonValue> = {};
    if (data.journalContent !== undefined)
      fields.journalContent = data.journalContent as Prisma.InputJsonValue;
    if (data.activityJournals !== undefined)
      fields.activityJournals = data.activityJournals as Prisma.InputJsonValue;
    if (data.assessmentResponses !== undefined)
      fields.assessmentResponses = data.assessmentResponses as Prisma.InputJsonValue;
    if (data.goalPlanData !== undefined)
      fields.goalPlanData = data.goalPlanData as Prisma.InputJsonValue;
    if (data.activitySteps !== undefined)
      fields.activitySteps = data.activitySteps as Prisma.InputJsonValue;
    if (data.careerSearchHistory !== undefined)
      fields.careerSearchHistory = data.careerSearchHistory as Prisma.InputJsonValue;
    if (data.financialPlanData !== undefined)
      fields.financialPlanData = data.financialPlanData as Prisma.InputJsonValue;

    const workspace = await prisma.studentLessonWorkspace.upsert({
      where: { lessonProgressId: progress.id },
      create: { studentId: userId, lessonProgressId: progress.id, ...fields },
      update: fields,
      select: WORKSPACE_SELECT,
    });

    return NextResponse.json({ data: workspace }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to save workspace.",
      logTag: "[curriculum/workspace][PUT]",
    });
  }
}
