import { NextRequest, NextResponse } from "next/server";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { parseReportDateRange, parseThresholdPercent } from "@/lib/curriculum/manage-reports-api";
import { clampDateRange } from "@/lib/curriculum/manage-reports";
import { fetchStudentReportRows } from "@/lib/curriculum/manage-reports-students";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type { StudentReportRow } from "@/lib/curriculum/manage-reports-students";

/**
 * GET /api/curriculum/manage/analytics/students
 * ORG_ADMIN: all org students. TEACHER: their classes only.
 * Query params: classId?, from?, to?, riskOnly?, threshold?
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) return access.response as NextResponse;

    const { organizationId, role } = access.membership;
    const sp = req.nextUrl.searchParams;

    const range = parseReportDateRange(sp.get("from"), sp.get("to"));
    if (!range.ok) return range.response as NextResponse;

    const { from, to } = clampDateRange(range.from, range.to);

    const isTeacher = role === "TEACHER";

    const students = await fetchStudentReportRows({
      organizationId,
      classIdFilter: sp.get("classId") ?? "",
      teacherIdFilter: isTeacher ? userId : (sp.get("teacherId") ?? ""),
      curriculumIdFilter: sp.get("curriculumId") ?? "",
      startedAfterRaw: sp.get("startedAfter") ?? "",
      startedBeforeRaw: sp.get("startedBefore") ?? "",
      from,
      to,
      riskOnly: sp.get("riskOnly") === "true",
      threshold: parseThresholdPercent(sp.get("threshold")),
    });

    return NextResponse.json({ students });
  } catch (e) {
    return apiErrorResponse(e, {
      logTag: "[curriculum/manage/analytics/students]",
    }) as NextResponse;
  }
}
