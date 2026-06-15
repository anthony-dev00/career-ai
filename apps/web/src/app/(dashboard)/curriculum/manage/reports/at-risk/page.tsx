import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { reportsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { AtRiskReportClient } from "@/components/curriculum/reports/AtRiskReportClient";

export default function AtRiskReportPage() {
  return (
    <>
      <StaffPageHeader
        breadcrumbs={reportsTrail("At-Risk")}
        title="Reports — At-Risk"
        description="Students flagged for low completion, low scores, or inactivity."
      />
      <AtRiskReportClient />
    </>
  );
}
