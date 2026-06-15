import { NextResponse } from "next/server";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) {
      return access.response;
    }

    const { membership } = access;
    const orgId = membership.organizationId;
    const role = membership.role;

    const totalMembers = await prisma.organizationMember.count({
      where: { organizationId: orgId, status: "ACTIVE", suspended: false },
    });

    const teacherCount = await prisma.organizationMember.count({
      where: { organizationId: orgId, role: "TEACHER", status: "ACTIVE", suspended: false },
    });

    const studentCount = await prisma.organizationMember.count({
      where: { organizationId: orgId, role: "STUDENT", status: "ACTIVE", suspended: false },
    });

    const classIds = (
      await prisma.class.findMany({
        where: { organizationId: orgId, isActive: true },
        select: { id: true },
      })
    ).map((cls) => cls.id);

    const totalLessons =
      (classIds.length > 0
        ? await prisma.classCurriculumLesson.count({
            where: {
              classWeek: {
                classUnit: {
                  classCurriculum: {
                    class: { id: { in: classIds } },
                  },
                },
              },
            },
          })
        : 0) ?? 0;

    const completedLessonsAllStudents =
      classIds.length > 0
        ? await prisma.studentLessonProgress.count({
            where: {
              classId: { in: classIds },
              status: "COMPLETED",
            },
          })
        : 0;

    const avgCompletion =
      role === "ORG_ADMIN" && studentCount > 0 && totalLessons > 0
        ? Math.round((completedLessonsAllStudents / (studentCount * totalLessons)) * 100)
        : 0;

    if (role === "ORG_ADMIN") {
      return NextResponse.json({
        data: {
          role,
          totalMembers,
          teacherCount,
          studentCount,
          avgCompletion: Math.min(100, Math.max(0, avgCompletion)),
        },
      });
    }

    // TEACHER view
    const myClassIds = (
      await prisma.class.findMany({
        where: { organizationId: orgId, teacherId: userId, isActive: true },
        select: { id: true },
      })
    ).map((cls) => cls.id);

    const myStudentIds = new Set(
      (
        await prisma.classEnrollment.findMany({
          where: { classId: { in: myClassIds }, isActive: true },
          select: { studentId: true },
        })
      ).map((enrollment) => enrollment.studentId),
    );

    const myStudents = myStudentIds.size;

    const myTotalLessons =
      myClassIds.length > 0
        ? await prisma.classCurriculumLesson.count({
            where: {
              classWeek: {
                classUnit: {
                  classCurriculum: {
                    class: { id: { in: myClassIds } },
                  },
                },
              },
            },
          })
        : 0;

    const myCompletedLessons =
      myClassIds.length > 0
        ? await prisma.studentLessonProgress.count({
            where: {
              classId: { in: myClassIds },
              status: "COMPLETED",
            },
          })
        : 0;

    const teacherAvgCompletion =
      myStudents > 0 && myTotalLessons > 0
        ? Math.round((myCompletedLessons / (myStudents * myTotalLessons)) * 100)
        : 0;

    const quizzesTaken =
      myClassIds.length > 0
        ? await prisma.studentQuizSubmission.count({ where: { classId: { in: myClassIds } } })
        : 0;

    const testsPassed =
      myClassIds.length > 0
        ? await prisma.studentTestSubmission.count({ where: { classId: { in: myClassIds }, passed: true } })
        : 0;

    return NextResponse.json({
      data: {
        role,
        myStudents,
        avgCompletion: Math.min(100, Math.max(0, teacherAvgCompletion)),
        quizzesTaken,
        testsPassed,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load manage overview.",
      logTag: "[curriculum/manage][GET /overview]",
    });
  }
}
