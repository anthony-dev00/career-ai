import { NextRequest, NextResponse } from "next/server";

import { parseReportDateRange } from "@/lib/curriculum/manage-reports-api";
import { fetchCompletionReport } from "@/lib/curriculum/manage-reports";
import { requireTeacherClassAccess } from "@/lib/curriculum/teacher-class-access";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/curriculum/manage/reports/completion?classId=&from=&to=
 * Completion rates by time bucket, unit, and week for the class curriculum.
 */
export async function GET(req: NextRequest) {
  try {
    const { userId, session } = await getUser();
    const classId = req.nextUrl.searchParams.get("classId");
    if (!classId?.trim()) {
      return NextResponse.json({ error: "classId is required" }, { status: 400 });
    }

    const auth = await requireTeacherClassAccess(
      userId,
      session?.user?.organizationId,
      classId.trim(),
    );
    if (!auth.ok) return auth.response;

    const range = parseReportDateRange(
      req.nextUrl.searchParams.get("from"),
      req.nextUrl.searchParams.get("to"),
    );
    if (!range.ok) return range.response;

    const report = await fetchCompletionReport(
      auth.data.classId,
      range.from,
      range.to,
    );
    if (!report) {
      return NextResponse.json(
        { error: "No active curriculum for this class" },
        { status: 404 },
      );
    }

    return NextResponse.json(report);
  } catch (e) {
    return apiErrorResponse(e, {
      logTag: "[curriculum/manage/reports/completion]",
    });
  }
}
