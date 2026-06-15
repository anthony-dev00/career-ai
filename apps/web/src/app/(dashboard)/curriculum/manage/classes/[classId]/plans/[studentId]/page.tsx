import { redirect } from "next/navigation";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { StudentPlanReviewClient } from "@/components/curriculum/teacher/StudentPlanReviewClient";

interface PageProps {
  params: Promise<{ classId: string; studentId: string }>;
  searchParams: Promise<{ lessonId?: string }>;
}

export default async function StudentPlanReviewPage({
  params,
  searchParams,
}: PageProps) {
  const { classId, studentId } = await params;
  const { lessonId } = await searchParams;

  const { userId, session } = await getUser();
  const organizationId = session?.user?.organizationId;

  if (!userId) {
    redirect("/curriculum/manage/classes");
  }

  const auth = await validateClassAccess(userId, organizationId);
  if (!auth.authorized) {
    redirect("/curriculum/manage/classes");
  }

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      name: true,
      teacherId: true,
      organizationId: true,
      isActive: true,
      enrollments: {
        where: {
          studentId,
          isActive: true,
        },
        select: {
          id: true,
        },
      },
    },
  });

  if (!cls || !cls.isActive || cls.organizationId !== organizationId) {
    redirect("/curriculum/manage/classes");
  }

  if (auth.role === "TEACHER" && cls.teacherId !== userId) {
    redirect("/curriculum/manage/classes");
  }

  if (cls.enrollments.length === 0) {
    redirect(`/curriculum/manage/classes/${classId}/plans`);
  }

  return (
    <StudentPlanReviewClient
      classId={classId}
      className={cls.name}
      studentId={studentId}
      reviewerId={userId}
      selectedLessonId={lessonId}
    />
  );
}
