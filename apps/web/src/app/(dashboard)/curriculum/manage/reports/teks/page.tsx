import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { reportsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { TeksReportClient } from "@/components/curriculum/reports/TeksReportClient";

export default function TeksReportPage() {
  return (
    <>
      <StaffPageHeader
        breadcrumbs={reportsTrail("TEKS Coverage")}
        title="Reports — TEKS Coverage"
        description="Standards coverage by unit and lesson activity within the selected date range."
      />
      <TeksReportClient />
    </>
  );
}
