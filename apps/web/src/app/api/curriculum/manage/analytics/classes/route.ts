import { NextResponse } from "next/server";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { fetchClassesAnalyticsTable } from "@/lib/curriculum/analytics-queries";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) return access.response as NextResponse;

    const { organizationId, role } = access.membership;

    const classes = await fetchClassesAnalyticsTable(organizationId, role, userId);
    return NextResponse.json({ classes });
  } catch (e) {
    return apiErrorResponse(e, {
      logTag: "[curriculum/manage/analytics/classes]",
    }) as NextResponse;
  }
}
