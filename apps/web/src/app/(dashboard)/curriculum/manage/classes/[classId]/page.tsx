import { redirect } from "next/navigation";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess, formatClassData } from "@/lib/curriculum/helpers";
import type {
  ClassQuickStats,
  JoinCodeData,
} from "@/lib/curriculum/types";
import { ClassDashboardClient } from "@/components/curriculum/class-dashboard-client";
import { TeacherPeerAssignment } from "@/components/curriculum/teacher/TeacherPeerAssignment";

interface PageProps {
  params: Promise<{ classId: string }>;
}

/**
 * Renders the server-side class dashboard page including class overview, stats, unit progress, and a teacher peer-assignment UI when applicable.
 *
 * Fetches and validates the current user, loads class and curriculum data, computes enrollment and progress statistics, obtains the active join code, determines curriculum subscription status, prepares per-unit progress and peer-assignment data, and passes all required props to the client components.
 *
 * @param props.params - A promise that resolves to an object with `classId: string`
 * @returns A React element rendering the class dashboard and, when lessons and students exist, the teacher peer-assignment UI
 */
export default async function ClassDashboardPage({ params }: PageProps) {
  const { classId } = await params;
  const { userId, session } = await getUser();
  const organizationId = session?.user?.organizationId;

  const auth = await validateClassAccess(userId, organizationId);
  if (!auth.authorized) {
    redirect("/curriculum/manage/classes");
  }

  // Fetch class with all related data
  const cls = await prisma.class.findUnique({
    where: { id: classId },
    include: {
      teacher: { select: { name: true } },
      curriculum: {
        select: {
          name: true,
          template: { select: { id: true, modelType: true } },
          units: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              name: true,
              order: true,
              weeks: {
                orderBy: { order: "asc" },
                select: {
                  weekNumber: true,
                  lessons: {
                    orderBy: { order: "asc" },
                    select: { id: true, title: true },
                  },
                  quiz: { select: { id: true } },
                  test: { select: { id: true } },
                },
              },
            },
          },
        },
      },
      _count: { select: { enrollments: { where: { isActive: true } } } },
    },
  });

  if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
    redirect("/curriculum/manage/classes");
  }

  if (auth.role === "TEACHER" && cls.teacherId !== userId) {
    redirect("/curriculum/manage/classes");
  }

  const classData = formatClassData(cls);

  // Fetch active join code
  const activeInviteCode = await prisma.classInviteCode.findFirst({
    where: { classId, isActive: true },
    orderBy: { createdAt: "desc" },
  });

  const joinCode: JoinCodeData | null = activeInviteCode
    ? {
        code: activeInviteCode.code,
        isActive: activeInviteCode.isActive,
        expiresAt: activeInviteCode.expiresAt?.toISOString() ?? null,
        maxUses: activeInviteCode.maxUses,
        usedCount: activeInviteCode.usedCount,
        createdAt: activeInviteCode.createdAt.toISOString(),
      }
    : null;

  // Build curriculum summary
  const curriculumInfo = cls.curriculum
    ? {
        templateName: cls.curriculum.name,
        modelType: cls.curriculum.template.modelType,
        unitCount: cls.curriculum.units.length,
      }
    : null;

  // Check if the class's curriculum template is still subscribed
  let isTemplateSubscribed = true;
  if (cls.curriculum && organizationId) {
    const subscription = await prisma.orgCurriculumSubscription.findUnique({
      where: {
        organizationId_templateId: {
          organizationId,
          templateId: cls.curriculum.template.id,
        },
      },
      select: { id: true },
    });
    isTemplateSubscribed = !!subscription;
  }

  // Compute quick stats directly from Prisma
  const stats: ClassQuickStats = {
    studentCount: cls._count.enrollments,
    avgCompletionPercent: null,
    avgQuizScore: null,
    avgTestScore: null,
  };

  // Fetch active enrollments once — used by stats, unit progress, and peer review
  const activeEnrollments =
    cls._count.enrollments > 0
      ? await prisma.classEnrollment.findMany({
          where: { classId, isActive: true },
          select: {
            studentId: true,
            student: {
              select: { id: true, name: true, email: true },
            },
          },
        })
      : [];

  const activeUserIds = activeEnrollments.map((e) => e.studentId);

  if (cls._count.enrollments > 0 && cls.curriculum) {

    // Gather all lesson/quiz/test IDs from curriculum
    const lessonIds = cls.curriculum.units.flatMap((u) =>
      u.weeks.flatMap((w) => w.lessons.map((l) => l.id)),
    );
    const quizIds = cls.curriculum.units
      .flatMap((u) => u.weeks.map((w) => w.quiz?.id))
      .filter((id): id is string => Boolean(id));
    const testIds = cls.curriculum.units
      .flatMap((u) => u.weeks.map((w) => w.test?.id))
      .filter((id): id is string => Boolean(id));

    const totalLessons = lessonIds.length;

    // Query aggregated stats in parallel — scoped to active enrollments
    const [completedByStudent, quizAvgGroups, testAvgGroups] =
      await Promise.all([
        totalLessons > 0
          ? prisma.studentLessonProgress.groupBy({
              by: ["userId"],
              where: {
                classId,
                userId: { in: activeUserIds },
                classLessonId: { in: lessonIds },
                status: "COMPLETED",
              },
              _count: { _all: true },
            })
          : Promise.resolve([]),
        quizIds.length > 0
          ? prisma.studentQuizSubmission.groupBy({
              by: ["userId"],
              where: {
                classId,
                userId: { in: activeUserIds },
                classQuizId: { in: quizIds },
              },
              _avg: { score: true },
            })
          : Promise.resolve([]),
        testIds.length > 0
          ? prisma.studentTestSubmission.groupBy({
              by: ["userId"],
              where: {
                classId,
                userId: { in: activeUserIds },
                classTestId: { in: testIds },
              },
              _avg: { score: true },
            })
          : Promise.resolve([]),
      ]);

    // Compute class-wide averages
    const enrolledCount = cls._count.enrollments;
    if (totalLessons > 0 && enrolledCount > 0) {
      const totalRatio = completedByStudent.reduce(
        (sum, s) => sum + s._count._all / totalLessons,
        0,
      );
      stats.avgCompletionPercent = Math.round((totalRatio / enrolledCount) * 100);
    }

    const quizScores = quizAvgGroups
      .map((g) => g._avg.score)
      .filter((s): s is number => s !== null);
    if (quizScores.length > 0) {
      stats.avgQuizScore =
        Math.round(
          (quizScores.reduce((a, b) => a + b, 0) / quizScores.length) * 100,
        ) / 100;
    }

    const testScores = testAvgGroups
      .map((g) => g._avg.score)
      .filter((s): s is number => s !== null);
    if (testScores.length > 0) {
      stats.avgTestScore =
        Math.round(
          (testScores.reduce((a, b) => a + b, 0) / testScores.length) * 100,
        ) / 100;
    }
  }

  // Compute per-unit progress for teacher view — single batched query instead of N+1
  type UnitProgressSummary = {
    id: string;
    name: string;
    order: number;
    weekCount: number;
    lessonCount: number;
    avgCompletionPercent: number;
  };

  const unitProgress: UnitProgressSummary[] = [];

  if (cls.curriculum && cls._count.enrollments > 0) {
    // Build lesson → unit mapping and collect all lesson IDs up front
    const lessonIdsByUnit = new Map<string, string[]>();
    const allUnitLessonIds: string[] = [];

    for (const unit of cls.curriculum.units) {
      const ids = unit.weeks.flatMap((w) => w.lessons.map((l) => l.id));
      lessonIdsByUnit.set(unit.id, ids);
      for (const id of ids) allUnitLessonIds.push(id);
    }

    // Single groupBy query for all lessons across all units — scoped to active enrollments
    const completedRows =
      allUnitLessonIds.length > 0
        ? await prisma.studentLessonProgress.groupBy({
            by: ["userId", "classLessonId"],
            where: {
              classId,
              userId: { in: activeUserIds },
              classLessonId: { in: allUnitLessonIds },
              status: "COMPLETED",
            },
          })
        : [];

    // Build a map: unitId → studentId → completedLessonCount
    const lessonToUnitId = new Map<string, string>();
    for (const unit of cls.curriculum.units) {
      for (const id of lessonIdsByUnit.get(unit.id) ?? []) {
        lessonToUnitId.set(id, unit.id);
      }
    }

    const completedCountsByUnit = new Map<string, Map<string, number>>();
    for (const row of completedRows) {
      const unitId = lessonToUnitId.get(row.classLessonId);
      if (!unitId) continue;
      let byStudent = completedCountsByUnit.get(unitId);
      if (!byStudent) {
        byStudent = new Map<string, number>();
        completedCountsByUnit.set(unitId, byStudent);
      }
      byStudent.set(row.userId, (byStudent.get(row.userId) ?? 0) + 1);
    }

    for (const unit of cls.curriculum.units) {
      const lessonIds = lessonIdsByUnit.get(unit.id) ?? [];
      const totalLessons = lessonIds.length;

      let avgPercent = 0;
      if (totalLessons > 0) {
        const byStudent = completedCountsByUnit.get(unit.id);
        if (byStudent && byStudent.size > 0) {
          const totalRatio = Array.from(byStudent.values()).reduce(
            (sum, count) => sum + count / totalLessons,
            0,
          );
          avgPercent = Math.round((totalRatio / cls._count.enrollments) * 100);
        }
      }

      unitProgress.push({
        id: unit.id,
        name: unit.name,
        order: unit.order,
        weekCount: unit.weeks.length,
        lessonCount: totalLessons,
        avgCompletionPercent: avgPercent,
      });
    }
  }

  // Derive lesson list and student list for peer review assignment
  const lessons = cls.curriculum
    ? cls.curriculum.units.flatMap((unit) =>
        unit.weeks.flatMap((week) =>
          week.lessons.map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            unitTitle: `Unit ${unit.order} · Wk ${week.weekNumber}`,
          })),
        ),
      )
    : [];

  const students = activeEnrollments.map((e) => ({
    id: e.student.id,
    name: e.student.name,
    email: e.student.email,
  }));

  const isOrgAdmin = auth.role === "ORG_ADMIN";
  const isClassTeacher = cls.teacherId === userId;

  const teksUnitOptions =
    cls.curriculum?.units.map((u) => ({ id: u.id, name: u.name })) ?? [];

  return (
    <>
      <ClassDashboardClient
        classId={classId}
        classData={classData}
        stats={stats}
        joinCode={joinCode}
        curriculum={curriculumInfo}
        isTemplateSubscribed={isTemplateSubscribed}
        unitProgress={unitProgress}
        teksUnitOptions={teksUnitOptions}
        currentUserId={userId!}
        canManageAnnouncements={isClassTeacher || isOrgAdmin}
        announcementsIsOrgAdmin={isOrgAdmin}
        role={auth.role as "ORG_ADMIN" | "TEACHER"}
      />
      {lessons.length > 0 && students.length > 0 && (
        <div className="mx-auto max-w-5xl px-6 pb-8">
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
            <TeacherPeerAssignment classId={classId} lessons={lessons} students={students} />
          </div>
        </div>
      )}
    </>
  );
}
