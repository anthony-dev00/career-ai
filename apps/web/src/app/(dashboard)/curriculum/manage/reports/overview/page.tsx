import { redirect } from "next/navigation";

import { getMemberRole } from "@/lib/curriculum/helpers";
import { getServerSession } from "@/lib/auth/server";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { reportsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { OverviewReportClient } from "@/components/curriculum/reports/OverviewReportClient";

export default async function OverviewReportPage() {
  const session = await getServerSession();
  if (!session?.user?.id) redirect("/auth/signin");

  const { id: userId, organizationId } = session.user;
  if (!organizationId) redirect("/auth/signin");

  const role = await getMemberRole(userId, organizationId);
  if (role !== "ORG_ADMIN") redirect("/curriculum/manage/reports/completion");

  return (
    <>
      <StaffPageHeader
        breadcrumbs={reportsTrail("Overview")}
        title="Reports — Overview"
        description="Org-wide completion summary across all classes. Filter by teacher, curriculum, or start date."
      />
      <OverviewReportClient />
    </>
  );
}
