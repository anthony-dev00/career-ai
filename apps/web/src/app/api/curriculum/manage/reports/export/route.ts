import { NextRequest } from "next/server";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { parseReportDateRange, parseThresholdPercent } from "@/lib/curriculum/manage-reports-api";
import { clampDateRange } from "@/lib/curriculum/manage-reports";
import { fetchStudentReportRows } from "@/lib/curriculum/manage-reports-students";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeCSV(value: string | null | undefined): string {
  const s = value ?? "";
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * GET /api/curriculum/manage/reports/export
 * ORG_ADMIN only. Returns student report as a CSV download.
 *
 * Accepts the same query params as /students: classId?, teacherId?, curriculumId?,
 * startedAfter?, startedBefore?, from?, to?, riskOnly?, threshold?
 */
export async function GET(req: NextRequest): Promise<Response> {
  const { userId } = await getUser();
  if (!userId) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const access = await requireActiveCurriculumManageMembership(userId);
  if ("response" in access) {
    return access.response;
  }

  if (!canAdministerOrg(access.membership.role)) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
  }

  const { organizationId } = access.membership;
  const sp = req.nextUrl.searchParams;

  const range = parseReportDateRange(sp.get("from"), sp.get("to"));
  if (!range.ok) {
    return new Response(JSON.stringify({ error: "Invalid date range" }), { status: 400 });
  }

  const { from, to } = clampDateRange(range.from, range.to);

  const students = await fetchStudentReportRows({
    organizationId,
    classIdFilter: sp.get("classId") ?? "",
    teacherIdFilter: sp.get("teacherId") ?? "",
    curriculumIdFilter: sp.get("curriculumId") ?? "",
    startedAfterRaw: sp.get("startedAfter") ?? "",
    startedBeforeRaw: sp.get("startedBefore") ?? "",
    from,
    to,
    riskOnly: sp.get("riskOnly") === "true",
    threshold: parseThresholdPercent(sp.get("threshold")),
  });

  const header = [
    "Student Name",
    "Email",
    "Class",
    "Teacher",
    "Completion %",
    "Quiz Avg %",
    "Test Avg %",
    "Risk Flags",
    "Last Active",
  ].join(",");

  const rows = students.map((s) =>
    [
      escapeCSV(s.name),
      escapeCSV(s.email),
      escapeCSV(s.className),
      escapeCSV(s.teacherName),
      escapeCSV(String(s.completionPercent)),
      escapeCSV(s.quizAvgPercent != null ? String(s.quizAvgPercent) : ""),
      escapeCSV(s.testAvgPercent != null ? String(s.testAvgPercent) : ""),
      escapeCSV(s.riskFlags.join("; ")),
      escapeCSV(s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleDateString() : ""),
    ].join(","),
  );

  const csv = [header, ...rows].join("\n");
  const date = new Date().toISOString().slice(0, 10);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="student-report-${date}.csv"`,
    },
  });
}
