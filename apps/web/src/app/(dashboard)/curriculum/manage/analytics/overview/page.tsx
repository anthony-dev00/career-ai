import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { getMemberRole } from "@/lib/curriculum/helpers";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { analyticsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { OrgOverviewClient } from "@/components/curriculum/analytics/overview/OrgOverviewClient";
import { ExportPdfButton } from "@/components/curriculum/analytics/ExportPdfButton";

export default async function AnalyticsOverviewPage() {
  const session = await getServerSession();
  if (!session?.user?.id) redirect("/auth/signin");

  const { id: userId, organizationId } = session.user;
  if (!organizationId) redirect("/auth/signin");

  const role = await getMemberRole(userId, organizationId);
  if (role === "STUDENT") redirect("/curriculum/manage");

  return (
    <>
      <StaffPageHeader
        breadcrumbs={analyticsTrail("Overview")}
        title="Analytics — Overview"
        description="High-level metrics across your organization."
        primaryAction={<ExportPdfButton section="overview" />}
      />
      <OrgOverviewClient role={role} />
    </>
  );
}
