import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { CAREER_CLUSTERS } from "@/lib/career/types";
import { OnboardingPageClient } from "./OnboardingPageClient";

export default async function OnboardingPage() {
  const { userId, session } = await getUser();

  if (!userId) redirect("/auth/signin");

  // Staff skip onboarding entirely
  const role = session?.user?.organizationRole ?? null;
  if (role === "TEACHER" || role === "ORG_ADMIN") redirect("/curriculum/manage");

  // Already completed → go straight to curriculum
  const profile = await prisma.userProfile.findUnique({
    where: { userId },
    select: { onboardingCompleted: true },
  });
  if (profile?.onboardingCompleted) redirect("/curriculum");

  const [user, careerCount, careerTitles] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    prisma.careerData.count(),
    prisma.careerData.findMany({
      select: { title: true, cluster: true },
      orderBy: { title: "asc" },
      take: 500,
    }),
  ]);

  return (
    <OnboardingPageClient
      userName={user?.name ?? null}
      careerCount={careerCount}
      careerTitles={careerTitles}
      clusterCount={CAREER_CLUSTERS.length}
    />
  );
}
