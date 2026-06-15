import { NextRequest, NextResponse } from "next/server";
import { OrganizationMemberStatus } from "@thorneai/db";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string }> };

// ─── GET: teacher views all student workspaces for a specific lesson ──────
// Requires ?lessonId=<id> query parameter.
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

    const { classId } = await params;

    const { searchParams } = new URL(req.url);
    const lessonId = searchParams.get("lessonId");

    if (!lessonId) {
      return NextResponse.json(
        { error: "Missing required query parameter: lessonId" },
        { status: 400 },
      );
    }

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

    // Verify the lesson belongs to this class
    const lesson = await prisma.classCurriculumLesson.findFirst({
      where: {
        id: lessonId,
        classWeek: { classUnit: { classCurriculum: { classId } } },
      },
      select: { id: true, title: true },
    });

    if (!lesson) {
      return NextResponse.json(
        { error: "Lesson not found in this class" },
        { status: 404 },
      );
    }

    // Single round-trip: pull enrollments and nest the per-lesson
    // progress + workspace directly under each student. Was previously
    // two queries (enrollments, then progress by userId IN (…)) joined
    // in app code; collapsing to a relational filter halves the DB
    // round-trips and keeps the response shape identical.
    const enrollments = await prisma.classEnrollment.findMany({
      where: { classId, isActive: true },
      select: {
        student: {
          select: {
            id: true,
            name: true,
            email: true,
            lessonProgress: {
              where: { classId, classLessonId: lessonId },
              select: {
                status: true,
                startedAt: true,
                completedAt: true,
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
              take: 1,
            },
          },
        },
      },
      orderBy: { student: { name: "asc" } },
    });

    const students = enrollments.map((e) => {
      const progress = e.student.lessonProgress[0];
      return {
        userId: e.student.id,
        userName: e.student.name ?? "",
        userEmail: e.student.email ?? "",
        status: progress?.status ?? "NOT_STARTED",
        startedAt: progress?.startedAt?.toISOString() ?? null,
        completedAt: progress?.completedAt?.toISOString() ?? null,
        workspace: progress?.workspace
          ? {
              journalContent: progress.workspace.journalContent,
              activityJournals: progress.workspace.activityJournals as Record<string, unknown> | null,
              assessmentResponses: progress.workspace.assessmentResponses,
              goalPlanData: progress.workspace.goalPlanData,
              activitySteps: progress.workspace.activitySteps,
              careerSearchHistory: progress.workspace.careerSearchHistory,
              financialPlanData: progress.workspace.financialPlanData,
              updatedAt: progress.workspace.updatedAt.toISOString(),
            }
          : null,
      };
    });

    return NextResponse.json(
      {
        data: {
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          students,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load batch workspaces.",
      logTag: "[curriculum/teacher/workspaces][GET batch]",
    });
  }
}
