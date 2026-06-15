import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { toPrismaJsonValue } from "@/lib/json/prisma";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";
import { authorizeTeacherPlanAccess } from "../_auth";
import { normalizeGoalPlan } from "../_goal-plan";

type Params = { params: Promise<{ classId: string; userId: string }> };

const reviewCommentSchema = z.object({
  lessonId: z.string().min(1),
  sectionId: z.string().min(1),
  comment: z.string(),
});

type GoalPlanTeacherCommentRecord = {
  id: string;
  sectionId: string;
  teacherId: string;
  teacherName: string;
  comment: string;
  createdAt: string;
  updatedAt: string;
};

function normalizeCommentRecord(value: unknown): GoalPlanTeacherCommentRecord | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Partial<GoalPlanTeacherCommentRecord>;
  if (
    typeof record.id !== "string" ||
    typeof record.sectionId !== "string" ||
    typeof record.teacherId !== "string" ||
    typeof record.teacherName !== "string" ||
    typeof record.comment !== "string" ||
    typeof record.createdAt !== "string" ||
    typeof record.updatedAt !== "string"
  ) {
    return null;
  }

  return record as GoalPlanTeacherCommentRecord;
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { userId: requesterId, session } = await getUser();

    if (!requesterId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, userId: studentId } = await params;
    const access = await authorizeTeacherPlanAccess(
      classId,
      requesterId,
      session?.user?.organizationId,
    );
    if (!access.authorized) {
      return access.response;
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body" },
        { status: 400 },
      );
    }

    const parsed = reviewCommentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { lessonId, sectionId, comment } = parsed.data;

    const enrollment = await prisma.classEnrollment.findUnique({
      where: {
        classId_studentId: {
          classId,
          studentId,
        },
      },
      select: {
        isActive: true,
      },
    });

    if (!enrollment?.isActive) {
      return NextResponse.json(
        { error: "Student not enrolled in this class" },
        { status: 404 },
      );
    }

    const progress = await prisma.studentLessonProgress.findFirst({
      where: {
        classId,
        userId: studentId,
        classLessonId: lessonId,
      },
      select: {
        id: true,
        workspace: {
          select: {
            id: true,
            goalPlanData: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!progress?.workspace?.goalPlanData || typeof progress.workspace.goalPlanData !== "object") {
      return NextResponse.json(
        { error: "Goal plan not found for this lesson" },
        { status: 404 },
      );
    }

    const rawPlan = progress.workspace.goalPlanData as Record<string, unknown>;
    const sections = Array.isArray(rawPlan.sections) ? rawPlan.sections : [];
    const hasSection = sections.some(
      (section) =>
        section &&
        typeof section === "object" &&
        "id" in section &&
        section.id === sectionId,
    );

    if (!hasSection) {
      return NextResponse.json({ error: "Plan section not found" }, { status: 404 });
    }

    const teacherReview =
      rawPlan.teacherReview && typeof rawPlan.teacherReview === "object"
        ? (rawPlan.teacherReview as Record<string, unknown>)
        : {};
    const existingComments = Array.isArray(teacherReview.comments)
      ? teacherReview.comments
          .map((entry) => normalizeCommentRecord(entry))
          .filter((entry): entry is GoalPlanTeacherCommentRecord => entry !== null)
      : [];

    const trimmedComment = comment.trim();
    const now = new Date().toISOString();

    const nextComments = trimmedComment
      ? (() => {
          const existing = existingComments.find(
            (entry) =>
              entry.sectionId === sectionId && entry.teacherId === requesterId,
          );

          if (existing) {
            return existingComments.map((entry) =>
              entry.id === existing.id
                ? { ...entry, comment: trimmedComment, updatedAt: now }
                : entry,
            );
          }

          return [
            ...existingComments,
            {
              id: crypto.randomUUID(),
              sectionId,
              teacherId: requesterId,
              teacherName: session?.user?.name ?? "Teacher",
              comment: trimmedComment,
              createdAt: now,
              updatedAt: now,
            },
          ];
        })()
      : existingComments.filter(
          (entry) =>
            !(entry.sectionId === sectionId && entry.teacherId === requesterId),
        );

    const nextGoalPlan = {
      ...rawPlan,
      teacherReview: {
        comments: nextComments,
      },
    };

    const updateResult = await prisma.studentLessonWorkspace.updateMany({
      where: {
        id: progress.workspace.id,
        updatedAt: progress.workspace.updatedAt,
      },
      data: {
        goalPlanData: toPrismaJsonValue(nextGoalPlan),
      },
    });

    if (updateResult.count === 0) {
      return NextResponse.json(
        { error: "Goal plan was updated by another session. Please refresh and try again." },
        { status: 409 },
      );
    }

    const workspace = await prisma.studentLessonWorkspace.findUnique({
      where: {
        id: progress.workspace.id,
      },
      select: {
        goalPlanData: true,
        updatedAt: true,
      },
    });

    if (!workspace) {
      return NextResponse.json(
        { error: "Goal plan not found for this lesson" },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        data: {
          goalPlanData: normalizeGoalPlan(
            workspace.goalPlanData,
            workspace.updatedAt,
          ),
          updatedAt: workspace.updatedAt.toISOString(),
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to save teacher plan feedback.",
      logTag: "[curriculum/teacher/plans][PUT]",
    });
  }
}
