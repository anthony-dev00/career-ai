import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { getMemberRole } from "@/lib/curriculum/helpers";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { analyticsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { AtRiskAnalyticsClient } from "@/components/curriculum/analytics/at-risk/AtRiskAnalyticsClient";
import { ExportPdfButton } from "@/components/curriculum/analytics/ExportPdfButton";

export default async function AnalyticsAtRiskPage() {
  const session = await getServerSession();
  if (!session?.user?.id) redirect("/auth/signin");

  const { id: userId, organizationId } = session.user;
  if (!organizationId) redirect("/auth/signin");

  const role = await getMemberRole(userId, organizationId);
  if (role === "STUDENT") redirect("/curriculum/manage");

  return (
    <>
      <StaffPageHeader
        breadcrumbs={analyticsTrail("At-Risk")}
        title="Analytics — At-Risk Students"
        description="Students flagged for low completion, low scores, or inactivity."
        primaryAction={<ExportPdfButton section="at-risk" />}
      />
      <AtRiskAnalyticsClient role={role} />
    </>
  );
}
