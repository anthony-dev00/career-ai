import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import type { CurriculumUnitDetail } from "@/lib/curriculum/types";

interface RouteContext {
  params: Promise<{ classId: string; id: string }>;
}

export async function GET(_req: Request, { params }: RouteContext) {
  const { classId, id } = await params;

  const { userId, session } = await getUser();
  const organizationId = session?.user?.organizationId ?? null;
  const role = session?.user?.organizationRole ?? null;

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [enrollment, cls] = await Promise.all([
    prisma.classEnrollment.findUnique({
      where: {
        classId_studentId: {
          classId,
          studentId: userId,
        },
      },
      select: { isActive: true },
    }),
    prisma.class.findUnique({
      where: { id: classId },
      select: {
        teacherId: true,
        organizationId: true,
        isActive: true,
      },
    }),
  ]);

  if (!cls || !cls.isActive) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const isEnrolledStudent = enrollment?.isActive === true;
  const isClassTeacher = cls.teacherId === userId;
  const isOrgAdmin =
    role === "ORG_ADMIN" &&
    organizationId !== null &&
    cls.organizationId === organizationId;

  if (!isEnrolledStudent && !isClassTeacher && !isOrgAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const unit = await prisma.classCurriculumUnit.findFirst({
    where: {
      id,
      classCurriculum: { classId },
    },
    select: {
      id: true,
      name: true,
      description: true,
      order: true,
      toolType: true,
      teksCode: true,
      weeks: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          weekNumber: true,
          title: true,
          description: true,
          order: true,
          lessons: {
            select: {
              id: true,
              progress: {
                where: { userId, status: "COMPLETED" },
                select: { id: true },
              },
            },
          },
          quiz: {
            select: {
              id: true,
              submissions: {
                where: { userId },
                orderBy: { submittedAt: "desc" },
                take: 1,
                select: { score: true },
              },
            },
          },
          test: {
            select: {
              id: true,
              submissions: {
                where: { userId },
                orderBy: { submittedAt: "desc" },
                take: 1,
                select: { score: true, passed: true },
              },
            },
          },
        },
      },
    },
  });

  if (!unit) {
    return NextResponse.json({ error: "Unit not found" }, { status: 404 });
  }

  const response: CurriculumUnitDetail = {
    id: unit.id,
    name: unit.name,
    description: unit.description,
    order: unit.order,
    toolType: unit.toolType,
    teksCode: unit.teksCode,
    weeks: unit.weeks.map((week) => {
      const lessonCount = week.lessons.length;
      const lessonsCompleted = week.lessons.filter((l) => l.progress.length > 0).length;
      const latestQuiz = week.quiz?.submissions[0] ?? null;
      const latestTest = week.test?.submissions[0] ?? null;

      return {
        id: week.id,
        weekNumber: week.weekNumber,
        title: week.title,
        description: week.description,
        order: week.order,
        lessonCount,
        hasQuiz: Boolean(week.quiz),
        hasTest: Boolean(week.test),
        quizId: week.quiz?.id ?? null,
        testId: week.test?.id ?? null,
        lessonsCompleted,
        quizScore: latestQuiz?.score ?? null,
        testScore: latestTest?.score ?? null,
        testPassed: latestTest?.passed ?? null,
      };
    }),
  };

  return NextResponse.json(response);
}
