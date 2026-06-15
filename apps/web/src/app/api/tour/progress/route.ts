import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import type { TourProgressResponse } from "@thorneai/types";
import { isKnownModuleTourId } from "@/lib/tour/module-ids";
import { PAGE_TOUR_GROUPS } from "@/lib/tour/page-steps";

// Step 0 = not started/reset; 1..PAGE_TOUR_GROUPS.length correspond to page-tour
// groups. When moduleId is provided, no hard upper bound — modules may have
// different step counts (validated separately via isKnownModuleTourId).
const bodySchema = z.object({
  step: z.number().int().min(0),
  moduleId: z.string().optional(),
});

export async function POST(
  req: Request,
): Promise<NextResponse<TourProgressResponse>> {
  const { userId, session } = await getUser();

  if (!userId) {
    return NextResponse.json({ success: false }, { status: 401 });
  }

  const role = session?.user?.organizationRole ?? null;
  if (role !== "STUDENT") {
    return NextResponse.json({ success: false }, { status: 403 });
  }

  let parsed: { step: number; moduleId?: string };
  try {
    const body = (await req.json()) as unknown;
    const result = bodySchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json({ success: false }, { status: 400 });
    }
    parsed = result.data;
  } catch {
    return NextResponse.json({ success: false }, { status: 400 });
  }

  // Validate moduleId against known modules allowlist
  if (parsed.moduleId && !isKnownModuleTourId(parsed.moduleId)) {
    return NextResponse.json({ success: false }, { status: 400 });
  }

  // For the legacy/page tour, clamp to a known upper bound so a bad value can't
  // permanently park the user on a step that no longer exists.
  if (!parsed.moduleId && parsed.step > PAGE_TOUR_GROUPS.length) {
    return NextResponse.json({ success: false }, { status: 400 });
  }

  if (parsed.moduleId) {
    // Module-specific tour: read current moduleTourState, merge, write back
    const profile = await prisma.userProfile.findUnique({
      where: { userId },
      select: { moduleTourState: true },
    });

    const existing = (profile?.moduleTourState ?? {}) as Record<
      string,
      { completed?: boolean; currentStep?: number; startedAt?: string }
    >;

    const updated = {
      ...existing,
      [parsed.moduleId]: {
        ...(existing[parsed.moduleId] ?? {}),
        currentStep: parsed.step,
        ...(parsed.step > 0 && !existing[parsed.moduleId]?.startedAt
          ? { startedAt: new Date().toISOString() }
          : {}),
      },
    };

    await prisma.userProfile.upsert({
      where: { userId },
      update: { moduleTourState: updated },
      create: {
        userId,
        moduleTourState: {
          [parsed.moduleId]: {
            currentStep: parsed.step,
            startedAt: parsed.step > 0 ? new Date().toISOString() : undefined,
          },
        },
      },
    });

    return NextResponse.json({ success: true });
  }

  // Legacy dashboard tour
  const startedAt = parsed.step > 0 ? new Date() : null;

  await prisma.userProfile.upsert({
    where: { userId },
    update: {
      dashboardTourStep: parsed.step,
    },
    create: {
      userId,
      dashboardTourStep: parsed.step,
      dashboardTourStartedAt: startedAt,
    },
  });

  // Record the first time a returning user actually starts the tour. Guarded
  // by `dashboardTourStartedAt: null` so we never overwrite an earlier value.
  if (startedAt) {
    await prisma.userProfile.updateMany({
      where: { userId, dashboardTourStartedAt: null },
      data: { dashboardTourStartedAt: startedAt },
    });
  }

  return NextResponse.json({ success: true });
}
