import { redirect } from "next/navigation";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { TeacherPlansBatchClient } from "@/components/curriculum/teacher/TeacherPlansBatchClient";
import { ClassNavTabs } from "@/components/curriculum/manage/staff/ClassNavTabs";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { classDetailBreadcrumbs } from "@/components/curriculum/manage/staff/staff-breadcrumbs";

interface PageProps {
  params: Promise<{ classId: string }>;
}

export default async function TeacherPlansBatchPage({ params }: PageProps) {
  const { classId } = await params;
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
      teacherId: true,
      organizationId: true,
      isActive: true,
    },
  });

  if (!cls || !cls.isActive || cls.organizationId !== organizationId) {
    redirect("/curriculum/manage/classes");
  }

  if (auth.role === "TEACHER" && cls.teacherId !== userId) {
    redirect("/curriculum/manage/classes");
  }

  const role = auth.role as "ORG_ADMIN" | "TEACHER";

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={classDetailBreadcrumbs(cls.name)}
        title={cls.name}
        description="Student plans"
      />
      <ClassNavTabs classId={classId} role={role} />
      <TeacherPlansBatchClient classId={classId} className={cls.name} />
    </div>
  );
}
