import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@thorneai/db";

import type {
  GoalPlan,
  GoalPlanTeacherComment,
  TeacherPlanDetail,
  TeacherPlanListItem,
} from "@/lib/curriculum/types";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";
import { authorizeTeacherPlanAccess } from "./_auth";
import { normalizeGoalPlan } from "./_goal-plan";

type Params = { params: Promise<{ classId: string }> };

function getCommentCount(plan: GoalPlan): number {
  return Array.isArray(plan.teacherReview?.comments)
    ? plan.teacherReview.comments.filter(
        (comment: GoalPlanTeacherComment) =>
          typeof comment?.comment === "string" && comment.comment.trim().length > 0,
      )
        .length
    : 0;
}

function computeCompletionPercent(plan: GoalPlan): number {
  let completed = 0;
  let total = 0;

  for (const section of plan.sections) {
    if (section.type === "text") {
      total += 1;
      completed +=
        typeof section.value === "string" && section.value.trim().length > 0 ? 1 : 0;
      continue;
    }

    if (section.type === "list") {
      total += 1;
      completed += Array.isArray(section.value) &&
        section.value.some(
          (item) => typeof item?.text === "string" && item.text.trim().length > 0,
        )
        ? 1
        : 0;
      continue;
    }

    if (section.type === "timeline") {
      total += 1;
      completed += Array.isArray(section.value) &&
        section.value.some(
          (entry) =>
            (typeof entry?.date === "string" && entry.date.trim().length > 0) ||
            (typeof entry?.description === "string" &&
              entry.description.trim().length > 0),
        )
        ? 1
        : 0;
      continue;
    }

    if (section.type === "checklist" && Array.isArray(section.value)) {
      total += section.value.length;
      completed += section.value.filter((item) => item?.checked).length;
    }
  }

  if (Array.isArray(plan.milestones)) {
    total += plan.milestones.length;
    completed += plan.milestones.filter((milestone) => milestone?.completed).length;
  }

  return total === 0 ? 0 : Math.round((completed / total) * 100);
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId } = await params;
    const access = await authorizeTeacherPlanAccess(
      classId,
      userId,
      session?.user?.organizationId,
    );
    if (!access.authorized) {
      return access.response;
    }

    const { searchParams } = new URL(req.url);
    const studentId = searchParams.get("studentId");
    const lessonId = searchParams.get("lessonId");
    const templateType = searchParams.get("templateType");

    const enrollments = await prisma.classEnrollment.findMany({
      where: {
        classId,
        isActive: true,
        ...(studentId ? { studentId } : {}),
      },
      select: {
        studentId: true,
        student: {
          select: {
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        enrolledAt: "asc",
      },
    });

    if (enrollments.length === 0) {
      return NextResponse.json({ data: [] }, { status: 200 });
    }

    const studentIds = enrollments.map((enrollment) => enrollment.studentId);
    const studentMeta = new Map(
      enrollments.map((enrollment) => [
        enrollment.studentId,
        {
          name: enrollment.student.name ?? "Unknown",
          email: enrollment.student.email,
        },
      ]),
    );

    const progressRecords = await prisma.studentLessonProgress.findMany({
      where: {
        classId,
        userId: { in: studentIds },
        ...(lessonId ? { classLessonId: lessonId } : {}),
        workspace: {
          is: {
            goalPlanData: {
              not: Prisma.AnyNull,
            },
          },
        },
      },
      select: {
        userId: true,
        classLessonId: true,
        workspace: {
          select: {
            goalPlanData: true,
            updatedAt: true,
          },
        },
        classLesson: {
          select: {
            id: true,
            title: true,
            order: true,
          },
        },
      },
      orderBy: [{ userId: "asc" }, { classLesson: { order: "asc" } }],
    });

    const data: (TeacherPlanListItem | TeacherPlanDetail)[] = progressRecords
      .map((record) => {
        const plan = normalizeGoalPlan(
          record.workspace?.goalPlanData,
          record.workspace?.updatedAt,
        );
        if (!plan) {
          return null;
        }

        if (templateType && plan.templateType !== templateType) {
          return null;
        }

        const student = studentMeta.get(record.userId);
        if (!student) {
          return null;
        }

        const listItem: TeacherPlanListItem = {
          studentId: record.userId,
          studentName: student.name,
          studentEmail: student.email,
          lessonId: record.classLesson.id,
          lessonTitle: record.classLesson.title,
          lessonOrder: record.classLesson.order,
          templateType: plan.templateType,
          lastUpdated: plan.lastUpdated,
          completionPercent: computeCompletionPercent(plan),
          commentCount: getCommentCount(plan),
        };

        if (studentId) {
          return {
            ...listItem,
            goalPlanData: plan,
          } satisfies TeacherPlanDetail;
        }

        return listItem satisfies TeacherPlanListItem;
      })
      .filter(
        (record): record is TeacherPlanListItem | TeacherPlanDetail => record !== null,
      );

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load teacher plan reviews.",
      logTag: "[curriculum/teacher/plans][GET]",
    });
  }
}
