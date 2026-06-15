import { NextRequest, NextResponse } from "next/server";
import { OrganizationMemberStatus } from "@thorneai/db";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; userId: string }> };

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

// ─── GET: teacher views a student's workspace history in this class ──────────
// Supports pagination via ?page=1&pageSize=50 (both optional).
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { userId: requesterId, session } = await getUser();
    if (!requesterId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const organizationId = session?.user?.organizationId;
    if (!organizationId) {
      return NextResponse.json(
        { error: "No active organization" },
        { status: 400 },
      );
    }

    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId: requesterId },
      },
      select: { role: true, status: true, suspended: true },
    });

    if (
      !membership ||
      membership.status !== OrganizationMemberStatus.ACTIVE ||
      membership.suspended ||
      membership.role === "STUDENT"
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { classId, userId: studentId } = await params;

    // ── Parse optional pagination params ──────────────────────────────────
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, parseInt(searchParams.get("pageSize") ?? String(DEFAULT_PAGE_SIZE), 10) || DEFAULT_PAGE_SIZE),
    );

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: { teacherId: true, organizationId: true },
    });

    if (!cls || cls.organizationId !== organizationId) {
      return NextResponse.json({ error: "Class not found" }, { status: 404 });
    }

    if (membership.role === "TEACHER" && cls.teacherId !== requesterId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Verify the target student is actually enrolled
    const enrollment = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId } },
      select: { isActive: true },
    });

    if (!enrollment?.isActive) {
      return NextResponse.json(
        { error: "Student not enrolled in this class" },
        { status: 404 },
      );
    }

    // Total count for pagination metadata
    const totalCount = await prisma.studentLessonProgress.count({
      where: { userId: studentId, classId },
    });

    // Fetch paginated lesson progress records with their workspaces
    const progressRecords = await prisma.studentLessonProgress.findMany({
      where: { userId: studentId, classId },
      select: {
        classLessonId: true,
        status: true,
        startedAt: true,
        completedAt: true,
        classLesson: {
          select: { id: true, title: true, order: true },
        },
        workspace: {
          select: {
            journalContent: true,
            activityJournals: true,
            assessmentResponses: true,
            goalPlanData: true,
            activitySteps: true,
            careerSearchHistory: true,
            financialPlanData: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { classLesson: { order: "asc" } },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    const data = progressRecords.map((p) => ({
      lessonId: p.classLessonId,
      lessonTitle: p.classLesson.title,
      lessonOrder: p.classLesson.order,
      status: p.status,
      startedAt: p.startedAt?.toISOString() ?? null,
      completedAt: p.completedAt?.toISOString() ?? null,
      workspace: p.workspace
        ? {
            journalContent: p.workspace.journalContent,
            activityJournals: p.workspace.activityJournals as Record<string, unknown> | null,
            assessmentResponses: p.workspace.assessmentResponses,
            goalPlanData: p.workspace.goalPlanData,
            activitySteps: p.workspace.activitySteps,
            careerSearchHistory: p.workspace.careerSearchHistory,
            financialPlanData: p.workspace.financialPlanData,
            updatedAt: p.workspace.updatedAt.toISOString(),
          }
        : null,
    }));

    const totalPages = Math.ceil(totalCount / pageSize);

    return NextResponse.json({
      data,
      pagination: { page, pageSize, totalCount, totalPages },
    }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load student workspaces.",
      logTag: "[curriculum/teacher/workspaces][GET]",
    });
  }
}
