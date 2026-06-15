import { Suspense } from "react";
import { redirect } from "next/navigation";

import { getUser } from "@/utils/auth";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { prisma } from "@/lib/prisma";
import { SettingsClient } from "@/components/curriculum/manage/SettingsClient";

export default async function SettingsPage() {
  const { userId } = await getUser();
  if (!userId) redirect("/login");

  const access = await requireActiveCurriculumManageMembership(userId);
  if ("response" in access) redirect("/curriculum/manage");

  const { membership } = access;

  if (!canAdministerOrg(membership.role)) {
    redirect("/curriculum/manage");
  }

  const org = await prisma.organization.findUnique({
    where: { id: membership.organizationId },
    select: {
      id: true,
      name: true,
      slug: true,
      billingModel: true,
      tokenStartDate: true,
      tokenEndDate: true,
      tokensMonthly: true,
      timezone: true,
      createdAt: true,
      creditPool: {
        select: { creditsTotal: true, creditsUsed: true, bonusCredits: true },
      },
    },
  });

  if (!org) redirect("/curriculum/manage");

  const [memberCount, pendingInviteCount] = await Promise.all([
    prisma.organizationMember.count({
      where: { organizationId: membership.organizationId, status: "ACTIVE", suspended: false },
    }),
    prisma.organizationMember.count({
      where: { organizationId: membership.organizationId, status: "INVITED" },
    }),
  ]);

  return (
    <Suspense>
      <SettingsClient
        settings={{
          id: org.id,
          name: org.name,
          slug: org.slug,
          billingModel: org.billingModel,
          tokenStartDate: org.tokenStartDate.toISOString(),
          tokenEndDate: org.tokenEndDate?.toISOString() ?? null,
          tokensMonthly: org.tokensMonthly,
          timezone: org.timezone,
          memberCount,
          pendingInviteCount,
          createdAt: org.createdAt.toISOString(),
          creditPool: org.creditPool ?? null,
        }}
      />
    </Suspense>
  );
}
