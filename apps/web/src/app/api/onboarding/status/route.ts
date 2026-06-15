import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import type { OnboardingStatusResponse } from "@/lib/onboarding/types";

export async function GET(): Promise<NextResponse<OnboardingStatusResponse>> {
  const { userId, session } = await getUser();

  if (!userId) {
    return NextResponse.json({ completed: false, interests: null }, { status: 401 });
  }

  // Non-students are always considered "completed" — they never see the tour
  const role = session?.user?.organizationRole ?? null;
  if (role !== "STUDENT") {
    return NextResponse.json({ completed: true, interests: null });
  }

  const profile = await prisma.userProfile.findUnique({
    where: { userId },
    select: {
      onboardingCompleted: true,
      onboardingInterests: true,
    },
  });

  return NextResponse.json({
    completed: profile?.onboardingCompleted ?? false,
    interests: (profile?.onboardingInterests as OnboardingStatusResponse["interests"]) ?? null,
  });
}
