import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { reportsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { CompletionReportClient } from "@/components/curriculum/reports/CompletionReportClient";

export default function CompletionReportPage() {
  return (
    <>
      <StaffPageHeader
        breadcrumbs={reportsTrail("Completion")}
        title="Reports — Completion"
        description="Lesson, quiz, and test completion rates over time and by unit."
      />
      <CompletionReportClient />
    </>
  );
}
