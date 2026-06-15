import { NextRequest, NextResponse } from "next/server";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { parseReportDateRange, parseThresholdPercent } from "@/lib/curriculum/manage-reports-api";
import { clampDateRange } from "@/lib/curriculum/manage-reports";
import { fetchStudentReportRows } from "@/lib/curriculum/manage-reports-students";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type { StudentReportRow } from "@/lib/curriculum/manage-reports-students";

/**
 * GET /api/curriculum/manage/reports/students
 * ORG_ADMIN only. Returns per-student rows with risk flag dimensions.
 *
 * Query params: classId?, teacherId?, curriculumId?, startedAfter?, startedBefore?,
 *               from?, to?, riskOnly? (default false), threshold? (default 70)
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) {
      return access.response as NextResponse;
    }

    if (!canAdministerOrg(access.membership.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { organizationId } = access.membership;
    const sp = req.nextUrl.searchParams;

    const range = parseReportDateRange(sp.get("from"), sp.get("to"));
    if (!range.ok) return range.response as NextResponse;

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

    return NextResponse.json({ students });
  } catch (e) {
    return apiErrorResponse(e, {
      logTag: "[curriculum/manage/reports/students]",
    }) as NextResponse;
  }
}
