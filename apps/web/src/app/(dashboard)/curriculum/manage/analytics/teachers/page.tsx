import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { getMemberRole } from "@/lib/curriculum/helpers";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { analyticsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { TeachersAnalyticsClient } from "@/components/curriculum/analytics/teachers/TeachersAnalyticsClient";
import { ExportPdfButton } from "@/components/curriculum/analytics/ExportPdfButton";

export default async function AnalyticsTeachersPage() {
  const session = await getServerSession();
  if (!session?.user?.id) redirect("/auth/signin");

  const { id: userId, organizationId } = session.user;
  if (!organizationId) redirect("/auth/signin");

  const role = await getMemberRole(userId, organizationId);
  if (role !== "ORG_ADMIN") redirect("/curriculum/manage/analytics/overview");

  return (
    <>
      <StaffPageHeader
        breadcrumbs={analyticsTrail("Teachers")}
        title="Analytics — Teachers"
        description="Teacher workload, student counts, and engagement metrics."
        primaryAction={<ExportPdfButton section="teachers" />}
      />
      <TeachersAnalyticsClient />
    </>
  );
}
