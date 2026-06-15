import { redirect } from "next/navigation";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess, formatClassData } from "@/lib/curriculum/helpers";
import type { ClassEnrolledStudent } from "@/lib/curriculum/types";

import { StudentsPageClient } from "@/components/curriculum/students-page-client";

interface PageProps {
  params: Promise<{ classId: string }>;
}

export default async function ManageStudentsPage({ params }: PageProps) {
  const { classId } = await params;
  const { userId, session } = await getUser();
  const organizationId = session?.user?.organizationId;

  const auth = await validateClassAccess(userId, organizationId);
  if (!auth.authorized) {
    redirect("/curriculum/manage/classes");
  }

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    include: {
      teacher: { select: { name: true } },
      curriculum: { select: { name: true, template: { select: { modelType: true } } } },
      _count: { select: { enrollments: { where: { isActive: true } } } },
    },
  });

  if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
    redirect("/curriculum/manage/classes");
  }

  if (auth.role === "TEACHER" && cls.teacherId !== userId) {
    redirect("/curriculum/manage/classes");
  }

  const [enrollments, pendingEnrollments] = await Promise.all([
    prisma.classEnrollment.findMany({
      where: { classId, isActive: true },
      include: { student: { select: { name: true, email: true } } },
      orderBy: { enrolledAt: "asc" },
    }),
    prisma.pendingClassEnrollment.findMany({
      where: { classId },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const initialStudents: ClassEnrolledStudent[] = [
    ...enrollments.map((e) => ({
      userId: e.studentId,
      name: e.student.name ?? "Unknown",
      email: e.student.email,
      status: "ACTIVE" as const,
      enrolledAt: e.enrolledAt.toISOString(),
    })),
    ...pendingEnrollments.map((e) => ({
      userId: null,
      pendingEnrollmentId: e.id,
      name: e.invitedEmail,
      email: e.invitedEmail,
      status: "PENDING" as const,
      enrolledAt: e.createdAt.toISOString(),
    })),
  ];

  const initialClass = formatClassData(cls);

  return (
    <StudentsPageClient
      classId={classId}
      initialClass={initialClass}
      initialStudents={initialStudents}
    />
  );
}
