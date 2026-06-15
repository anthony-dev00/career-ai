import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { getMemberRole } from "@/lib/curriculum/helpers";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { analyticsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { CreditsAnalyticsClient } from "@/components/curriculum/analytics/credits/CreditsAnalyticsClient";
import { ExportPdfButton } from "@/components/curriculum/analytics/ExportPdfButton";

export default async function AnalyticsCreditsPage() {
  const session = await getServerSession();
  if (!session?.user?.id) redirect("/auth/signin");

  const { id: userId, organizationId } = session.user;
  if (!organizationId) redirect("/auth/signin");

  const role = await getMemberRole(userId, organizationId);
  if (role !== "ORG_ADMIN") redirect("/curriculum/manage/analytics/overview");

  return (
    <>
      <StaffPageHeader
        breadcrumbs={analyticsTrail("Credits")}
        title="Analytics — Credits"
        description="Credit pool balance, daily spend, and tool consumption breakdown."
        primaryAction={<ExportPdfButton section="credits" />}
      />
      <CreditsAnalyticsClient />
    </>
  );
}
