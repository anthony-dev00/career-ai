/**
 * Teacher: individual student assessment history
 *
 * Drop path:
 *   apps/web/src/app/(dashboard)/curriculum/classes/[classId]/students/[studentId]/assessments/page.tsx
 *
 * Accessible from: class roster / student detail page
 * Auth: teacher or org admin only
 */

import { redirect, notFound } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import Link from "next/link";      
import { ChevronLeft } from "lucide-react";
import { AssessmentHistory } from "@/components/curriculum/widgets/AssessmentHistory";

interface PageProps {
  params: Promise<{ classId: string; studentId: string }>;
}

export default async function StudentAssessmentHistoryPage({ params }: PageProps) {
  const { classId, studentId } = await params;
  const { userId, session } = await getUser();
  if (!userId) redirect("/login");

  const role = session?.user?.organizationRole ?? null;
  const isTeacher = role === "TEACHER" || role === "ORG_ADMIN";
  if (!isTeacher) redirect(`/curriculum/classes/${classId}`);

  // Verify the target student is enrolled
  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId } },
    select: {
      student: { select: { id: true, name: true, email: true } },
      class: { select: { name: true } },
    },
  });

  if (!enrollment) notFound();

  const { student, class: classData } = enrollment;

  return (
    <div className="p-4 lg:p-8">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Breadcrumb */}
        <Link
          href={`/curriculum/classes/${classId}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
          {classData?.name ?? "Back to class"}
        </Link>

        {/* Header */}
        <div>
          <h1 className="text-xl font-bold">{student.name ?? student.email}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Assessment History
          </p>
        </div>

        {/* History widget — teacher view */}
        <AssessmentHistory
          studentId={studentId}
          classId={classId}
          isTeacherView
        />
      </div>
    </div>
  );
}
