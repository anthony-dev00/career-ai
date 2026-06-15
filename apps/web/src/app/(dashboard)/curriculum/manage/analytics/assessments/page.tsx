import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { getMemberRole } from "@/lib/curriculum/helpers";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { analyticsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { AssessmentsAnalyticsClient } from "@/components/curriculum/analytics/assessments/AssessmentsAnalyticsClient";

export default async function AnalyticsAssessmentsPage() {
  const session = await getServerSession();
  if (!session?.user?.id) redirect("/auth/signin");

  const { id: userId, organizationId } = session.user;
  if (!organizationId) redirect("/auth/signin");

  const role = await getMemberRole(userId, organizationId);
  if (role === "STUDENT") redirect("/curriculum/manage");

  return (
    <>
      <StaffPageHeader
        breadcrumbs={analyticsTrail("Assessments")}
        title="Analytics — Assessments"
        description="Quiz and test score distributions, pass rates, and trends."
      />
      <AssessmentsAnalyticsClient role={role} />
    </>
  );
}
