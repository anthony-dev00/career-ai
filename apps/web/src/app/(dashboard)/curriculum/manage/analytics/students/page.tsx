import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { getMemberRole } from "@/lib/curriculum/helpers";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { analyticsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { StudentsAnalyticsClient } from "@/components/curriculum/analytics/students/StudentsAnalyticsClient";

export default async function AnalyticsStudentsPage() {
  const session = await getServerSession();
  if (!session?.user?.id) redirect("/auth/signin");

  const { id: userId, organizationId } = session.user;
  if (!organizationId) redirect("/auth/signin");

  const role = await getMemberRole(userId, organizationId);
  if (role === "STUDENT") redirect("/curriculum/manage");

  return (
    <>
      <StaffPageHeader
        breadcrumbs={analyticsTrail("Students")}
        title="Analytics — Students"
        description="Per-student progress, scores, risk flags, and activity."
      />
      <StudentsAnalyticsClient role={role} />
    </>
  );
}
