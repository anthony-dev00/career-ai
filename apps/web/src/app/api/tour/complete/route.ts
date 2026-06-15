import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import type { TourCompleteResponse } from "@thorneai/types";
import { isKnownModuleTourId } from "@/lib/tour/module-ids";

const bodySchema = z.object({
  completed: z.boolean().optional(),
  moduleId: z.string().optional(),
});

export async function POST(
  req: Request,
): Promise<NextResponse<TourCompleteResponse>> {
  const { userId, session } = await getUser();

  if (!userId) {
    return NextResponse.json({ success: false }, { status: 401 });
  }

  // Only students can complete the tour
  const role = session?.user?.organizationRole ?? null;
  if (role !== "STUDENT") {
    return NextResponse.json({ success: false }, { status: 403 });
  }

  let parsed: { completed?: boolean; moduleId?: string };
  try {
    const body = (await req.json()) as unknown;
    const result = bodySchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json({ success: false }, { status: 400 });
    }
    parsed = result.data;
  } catch {
    parsed = { completed: true };
  }

  // Validate moduleId against known modules allowlist
  if (parsed.moduleId && !isKnownModuleTourId(parsed.moduleId)) {
    return NextResponse.json({ success: false }, { status: 400 });
  }

  const completed = parsed.completed ?? true;

  if (parsed.moduleId) {
    // Module-specific completion
    const profile = await prisma.userProfile.findUnique({
      where: { userId },
      select: { moduleTourState: true },
    });

    const existing = (profile?.moduleTourState ?? {}) as Record<
      string,
      { completed?: boolean; currentStep?: number; completedAt?: string }
    >;

    const updated = {
      ...existing,
      [parsed.moduleId]: {
        ...(existing[parsed.moduleId] ?? {}),
        completed,
        currentStep: 0,
        ...(completed
          ? { completedAt: new Date().toISOString() }
          : { completedAt: undefined }),
      },
    };

    await prisma.userProfile.upsert({
      where: { userId },
      update: { moduleTourState: updated },
      create: {
        userId,
        moduleTourState: {
          [parsed.moduleId]: {
            completed,
            currentStep: 0,
            ...(completed ? { completedAt: new Date().toISOString() } : {}),
          },
        },
      },
    });

    return NextResponse.json({ success: true });
  }

  // Legacy dashboard tour completion
  const completedAt = completed ? new Date() : null;

  const ops: Promise<unknown>[] = [
    prisma.userProfile.upsert({
      where: { userId },
      update: {
        dashboardTourCompleted: completed,
        ...(completedAt ? { dashboardTourCompletedAt: completedAt } : { dashboardTourCompletedAt: null }),
        // Always reset step to 0 so completions and restarts both begin clean
        dashboardTourStep: 0,
      },
      create: {
        userId,
        dashboardTourCompleted: completed,
        dashboardTourCompletedAt: completedAt,
        dashboardTourStep: 0,
      },
    }),
  ];

  if (completed) {
    ops.push(
      prisma.userProfile.updateMany({
        where: { userId, dashboardTourCompletedAt: null },
        data: { dashboardTourCompletedAt: completedAt },
      }),
    );
  }

  await Promise.all(ops);

  return NextResponse.json({ success: true });
}
