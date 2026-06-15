import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth/server";
import { prisma, type Prisma } from "@thorneai/db";
import type {
  OnboardingCompleteRequest,
  OnboardingCompleteResponse,
} from "@/lib/onboarding/types";

export async function POST(
  req: Request,
): Promise<NextResponse<OnboardingCompleteResponse>> {
  const { userId, session } = await getUser();

  if (!userId) {
    return NextResponse.json({ success: false }, { status: 401 });
  }

  // Only students go through onboarding
  const role = session?.user?.organizationRole ?? null;
  if (role !== "STUDENT") {
    return NextResponse.json({ success: false }, { status: 403 });
  }

  let body: OnboardingCompleteRequest;
  try {
    const payload: unknown = await req.json();
    if (
      !payload ||
      typeof payload !== "object" ||
      !("interests" in payload)
    ) {
      return NextResponse.json({ success: false }, { status: 400 });
    }
    body = payload as OnboardingCompleteRequest;
  } catch {
    return NextResponse.json({ success: false }, { status: 400 });
  }
  const completedAt = new Date();

  const ops: Promise<unknown>[] = [
    prisma.userProfile.upsert({
      where: { userId },
      update: {
        onboardingCompleted: true,
        onboardingInterests: body.interests as unknown as Prisma.InputJsonValue,
      },
      create: {
        userId,
        onboardingCompleted: true,
        onboardingCompletedAt: completedAt,
        onboardingInterests: body.interests as unknown as Prisma.InputJsonValue,
      },
    }),
    prisma.userProfile.updateMany({
      where: { userId, onboardingCompletedAt: null },
      data: { onboardingCompletedAt: completedAt },
    }),
  ];

  // Persist the student's name if they provided one during onboarding and
  // their User record doesn't already have a name set.
  const rawInterests = body.interests as unknown as Record<string, unknown>;
  const providedName = typeof rawInterests.name === "string" ? rawInterests.name.trim() : undefined;
  if (providedName) {
    ops.push(
      prisma.user.updateMany({
        where: { id: userId, name: null },
        data: { name: providedName },
      }),
    );
  }

  await Promise.all(ops);

  return NextResponse.json({ success: true });
}
