import { redirect } from "next/navigation";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import {
  StudentWorkspaceViewerClient,
  type LessonMeta,
} from "@/components/curriculum/teacher/StudentWorkspaceViewerClient";

interface PageProps {
  params: Promise<{ classId: string; studentId: string }>;
}

/**
 * Teacher (or org admin) view of a single student's curriculum workspace data for every lesson in the class.
 */
export default async function ManageStudentWorkspacePage({ params }: PageProps) {
  const { classId, studentId } = await params;
  const { userId, session } = await getUser();
  const organizationId = session?.user?.organizationId;

  const auth = await validateClassAccess(userId, organizationId);
  if (!auth.authorized) {
    redirect("/curriculum/manage/classes");
  }

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      name: true,
      organizationId: true,
      teacherId: true,
      isActive: true,
    },
  });

  if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
    redirect("/curriculum/manage/classes");
  }

  if (auth.role === "TEACHER" && cls.teacherId !== userId) {
    redirect("/curriculum/manage/classes");
  }

  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId } },
    select: { isActive: true },
  });

  if (!enrollment?.isActive) {
    redirect(`/curriculum/manage/classes/${classId}/students`);
  }

  const student = await prisma.user.findUnique({
    where: { id: studentId },
    select: { name: true, email: true },
  });

  const studentName =
    student?.name?.trim() ||
    student?.email ||
    "Student";

  const curriculum = await prisma.classCurriculum.findFirst({
    where: { classId },
    select: {
      units: {
        orderBy: { order: "asc" },
        select: {
          name: true,
          order: true,
          weeks: {
            orderBy: { order: "asc" },
            select: {
              weekNumber: true,
              lessons: {
                orderBy: { order: "asc" },
                select: { id: true, title: true, order: true },
              },
            },
          },
        },
      },
    },
  });

  const lessonMeta: Record<string, LessonMeta> = {};
  for (const unit of curriculum?.units ?? []) {
    for (const week of unit.weeks) {
      for (const lesson of week.lessons) {
        lessonMeta[lesson.id] = {
          unitName: unit.name,
          unitOrder: unit.order,
          weekNumber: week.weekNumber,
          lessonTitle: lesson.title,
          lessonOrder: lesson.order,
        };
      }
    }
  }

  return (
    <StudentWorkspaceViewerClient
      classId={classId}
      className={cls.name}
      studentId={studentId}
      studentName={studentName}
      lessonMeta={lessonMeta}
    />
  );
}
