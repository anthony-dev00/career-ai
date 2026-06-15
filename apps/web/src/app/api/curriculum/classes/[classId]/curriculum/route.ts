import { NextRequest, NextResponse } from "next/server";

import type {
  ClassCurriculumOverview as ApiClassCurriculumOverview,
  CurriculumUnitSummary as ApiCurriculumUnitSummary,
} from "@thorneai/types/curriculum";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { apiErrorResponse } from "@/lib/server/api-errors";

type Params = { params: Promise<{ classId: string }> };

/**
 * Fetches the active curriculum overview for a class, including each unit's unlock status and completion percentage.
 *
 * The caller must be an authenticated teacher for the class, an enrolled student, or an organization admin with access.
 *
 * @param _req - Incoming request (unused).
 * @param params - Route parameters; must include `classId` identifying the class.
 * @returns On success, a JSON payload with `data: ApiClassCurriculumOverview`. May return 401 when unauthenticated, 403 when the caller lacks access, 404 when the class or active curriculum is not found, or a structured error response for other failures.
 */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;
    const organizationRole = session?.user?.organizationRole;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId } = await params;

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: {
        id: true,
        isActive: true,
        teacherId: true,
        organizationId: true,
      },
    });

    if (!cls || !cls.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const isTeacher = cls.teacherId === userId;
    let isEnrolled = false;
    let isOrgAdmin = false;

    if (!isTeacher) {
      const enrollment = await prisma.classEnrollment.findUnique({
        where: { classId_studentId: { classId, studentId: userId } },
        select: { isActive: true },
      });

      if (enrollment?.isActive) {
        isEnrolled = true;
      }

      if (
        organizationId &&
        cls.organizationId === organizationId &&
        organizationRole === "ORG_ADMIN"
      ) {
        isOrgAdmin = true;
      } else if (!isEnrolled && organizationId && cls.organizationId === organizationId) {
        const auth = await validateClassAccess(userId, organizationId);
        isOrgAdmin = auth.authorized && auth.role === "ORG_ADMIN";
      }

      if (!isEnrolled && !isOrgAdmin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const classCurriculum = await prisma.classCurriculum.findUnique({
      where: { classId },
      select: {
        id: true,
        isActive: true,
        templateId: true,
        name: true,
        template: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            modelType: true,
            totalWeeks: true,
          },
        },
        units: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            description: true,
            order: true,
            toolType: true,
            teksCode: true,
            teksDescription: true,
            weeks: {
              select: {
                lessons: {
                  select: { id: true, title: true, order: true },
                  orderBy: { order: "asc" },
                },
              },
            },
          },
        },
      },
    });

    if (!classCurriculum || !classCurriculum.isActive) {
      return NextResponse.json(
        { error: "No active curriculum found for this class" },
        { status: 404 },
      );
    }

    const lessonIds = Array.from(
      new Set(
        classCurriculum.units.flatMap((unit) =>
          unit.weeks.flatMap((week) => week.lessons.map((lesson) => lesson.id)),
        ),
      ),
    );

    const isNonStudentCaller = isTeacher || isOrgAdmin;

    const completedProgress =
      !isNonStudentCaller && lessonIds.length > 0
        ? await prisma.studentLessonProgress.findMany({
            where: {
              userId,
              classId,
              classLessonId: { in: lessonIds },
              status: "COMPLETED",
            },
            select: { classLessonId: true },
          })
        : [];

    const completedLessonIds = new Set(
      completedProgress.map((entry) => entry.classLessonId),
    );

    let previousUnitCompleted = true;
    const units: ApiCurriculumUnitSummary[] = classCurriculum.units.map((unit) => {
      const totalLessons = unit.weeks.reduce(
        (count, week) => count + week.lessons.length,
        0,
      );
      const completedLessons = unit.weeks.reduce(
        (count, week) =>
          count +
          week.lessons.filter((lesson) => completedLessonIds.has(lesson.id)).length,
        0,
      );
      const completionPercent =
        totalLessons === 0
          ? 100
          : isNonStudentCaller
            ? 0
            : Math.round((completedLessons / totalLessons) * 100);
      const isUnlocked = isNonStudentCaller ? true : previousUnitCompleted;

      previousUnitCompleted =
        isNonStudentCaller
          ? true
          : isUnlocked &&
            (totalLessons === 0 || completedLessons === totalLessons);

      return {
        id: unit.id,
        name: unit.name,
        description: unit.description,
        order: unit.order,
        toolType: unit.toolType,
        teksCode: unit.teksCode,
        teksDescription: unit.teksDescription,
        weekCount: unit.weeks.length,
        isUnlocked,
        completionPercent,
      };
    });

    const data: ApiClassCurriculumOverview = {
      id: classCurriculum.id,
      templateId: classCurriculum.templateId,
      name: classCurriculum.name,
      template: classCurriculum.template,
      units,
    };

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to fetch class curriculum.",
      logTag: "[GET /curriculum/classes/[classId]/curriculum]",
    });
  }
}
