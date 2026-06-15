import { NextRequest, NextResponse } from "next/server";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { fetchEngagementTimeSeries } from "@/lib/curriculum/analytics-queries";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function defaultRange(): { from: Date; to: Date } {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return { from, to };
}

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
    const defaults = defaultRange();
    const fromRaw = sp.get("from");
    const toRaw = sp.get("to");

    const from = fromRaw ? new Date(fromRaw) : defaults.from;
    const to = toRaw ? new Date(toRaw) : defaults.to;

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    }

    const data = await fetchEngagementTimeSeries(organizationId, role, userId, from, to);
    return NextResponse.json(data);
  } catch (e) {
    return apiErrorResponse(e, {
      logTag: "[curriculum/manage/analytics/engagement]",
    }) as NextResponse;
  }
}
