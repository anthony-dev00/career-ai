import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import type { TourStatusResponse } from "@thorneai/types";
import { isKnownModuleTourId } from "@/lib/tour/module-ids";

function withTourCacheHeaders<T>(res: NextResponse<T>): NextResponse<T> {
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export async function GET(req?: Request): Promise<NextResponse<TourStatusResponse>> {
  const { userId, session } = await getUser();

  if (!userId) {
    return withTourCacheHeaders(NextResponse.json(
      { completed: false, currentStep: 0 },
      { status: 401 },
    ));
  }

  // Non-students are always considered "completed" — they never see the tour
  const role = session?.user?.organizationRole ?? null;
  if (role !== "STUDENT") {
    return withTourCacheHeaders(NextResponse.json({ completed: true, currentStep: 0 }));
  }

  const rawModuleId = req ? new URL(req.url).searchParams.get("moduleId") : null;
  const moduleId =
    rawModuleId && isKnownModuleTourId(rawModuleId) ? rawModuleId : null;

  const profile = await prisma.userProfile.findUnique({
    where: { userId },
    select: {
      dashboardTourCompleted: true,
      dashboardTourStep: true,
      moduleTourState: true,
    },
  });

  // Module-specific tour state
  if (moduleId) {
    const state = profile?.moduleTourState as Record<
      string,
      { completed?: boolean; currentStep?: number }
    > | null;
    const moduleState = state?.[moduleId];
    return withTourCacheHeaders(NextResponse.json({
      completed: moduleState?.completed ?? false,
      currentStep: moduleState?.currentStep ?? 0,
    }));
  }

  // Legacy dashboard tour state
  return withTourCacheHeaders(NextResponse.json({
    completed: profile?.dashboardTourCompleted ?? false,
    currentStep: profile?.dashboardTourStep ?? 0,
  }));
}
