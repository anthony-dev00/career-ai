import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({
  targetCluster: z.string().trim().min(1).max(200).nullable(),
  targetRole: z.string().trim().min(1).max(200).nullable().optional(),
});

export async function PATCH(req: Request) {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const { targetCluster, targetRole } = parsed.data;

  const existing = await prisma.userProfile.findUnique({
    where: { userId: session.user.id },
    select: { onboardingInterests: true },
  });

  const prev =
    existing?.onboardingInterests &&
    typeof existing.onboardingInterests === "object" &&
    !Array.isArray(existing.onboardingInterests)
      ? (existing.onboardingInterests as Record<string, unknown>)
      : {};

  await prisma.userProfile.upsert({
    where: { userId: session.user.id },
    update: {
      onboardingInterests: { ...prev, targetCluster, targetRole: targetRole ?? null },
    },
    create: {
      userId: session.user.id,
      onboardingInterests: { targetCluster, targetRole: targetRole ?? null },
    },
  });

  return NextResponse.json({ ok: true });
}
