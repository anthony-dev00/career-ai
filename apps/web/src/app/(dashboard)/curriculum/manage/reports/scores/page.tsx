import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { reportsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { ScoresReportClient } from "@/components/curriculum/reports/ScoresReportClient";

export default function ScoresReportPage() {
  return (
    <>
      <StaffPageHeader
        breadcrumbs={reportsTrail("Scores")}
        title="Reports — Scores"
        description="Quiz and test score distributions for the selected class and date range."
      />
      <ScoresReportClient />
    </>
  );
}
