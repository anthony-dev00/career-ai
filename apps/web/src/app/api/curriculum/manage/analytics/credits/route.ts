import { NextResponse } from "next/server";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { fetchCreditsAnalytics } from "@/lib/curriculum/analytics-queries";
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

    if (!canAdministerOrg(access.membership.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const data = await fetchCreditsAnalytics(access.membership.organizationId);
    if (!data) {
      return NextResponse.json({ error: "No credit pool found" }, { status: 404 });
    }

    return NextResponse.json(data);
  } catch (e) {
    return apiErrorResponse(e, {
      logTag: "[curriculum/manage/analytics/credits]",
    }) as NextResponse;
  }
}
