import { NextResponse } from "next/server";
import { BillingModel, CreditTransactionType, UserStatus } from "@thorneai/db";

import { prisma } from "@/lib/prisma";
import { calculateRemainingCredits, ensureCreditWallet, refreshWalletIfNeeded } from "@/lib/server/credits";
import { getUser } from "@/utils/auth";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET() {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        activeOrganizationId: true,
        organizationMemberships: {
          where: { status: { in: ["ACTIVE", "INVITED"] } },
          select: {
            organizationId: true,
            organization: {
              select: {
                id: true,
                name: true,
                tokensMonthly: true,
                tokenStartDate: true,
                tokenEndDate: true,
                billingModel: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Prefer the user's active org so credits follow the org switcher. Fall
    // back to the first membership only when activeOrganizationId is unset or
    // points at an org the user is no longer a member of.
    //
    // Only resolve from validated memberships — never dereference
    // activeOrganizationId directly, or a user whose active org was revoked
    // could keep reading that org's credits.
    const activeMembership = user.activeOrganizationId
      ? user.organizationMemberships.find(
          (m) => m.organizationId === user.activeOrganizationId,
        )
      : undefined;
    const organization =
      activeMembership?.organization ??
      user.organizationMemberships[0]?.organization ??
      null;

    if (!organization) {
      return NextResponse.json({
        state: "no_organization" as const,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          status: user.status,
        },
      });
    }

    // ── POOLED billing branch ──────────────────────────────────────────────
    if (organization.billingModel === BillingModel.POOLED) {
      const [creditPool, member] = await Promise.all([
        prisma.creditPool.findUnique({
          where: { organizationId: organization.id },
        }),
        prisma.organizationMember.findUnique({
          where: {
            organizationId_userId: {
              organizationId: organization.id,
              userId: user.id,
            },
          },
        }),
      ]);

      if (!creditPool || !member) {
        return NextResponse.json({ error: "Pool configuration not found" }, { status: 404 });
      }

      const periodStart = organization.tokenStartDate;

      // Count DEBIT transactions per feature for this member in the current period
      const featureGroups = await prisma.creditTransaction.groupBy({
        by: ["feature"],
        _count: { _all: true },
        orderBy: { feature: "asc" },
        where: {
          organizationId: organization.id,
          memberId: member.id,
          type: CreditTransactionType.DEBIT,
          ...(periodStart ? { createdAt: { gte: periodStart } } : {}),
        },
      });

      const featureCounts: Record<string, number> = {};
      let totalRuns = 0;
      for (const row of featureGroups) {
        const count =
          row._count && typeof row._count === "object"
            ? ((row._count as { _all?: number })._all ?? 0)
            : 0;
        featureCounts[row.feature] = count;
        totalRuns += count;
      }

      return NextResponse.json({
        billingModel: "POOLED",
        organization: {
          id: organization.id,
          name: organization.name,
        },
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          status: user.status,
        },
        usage: {
          totalRuns,
          featureCounts,
        },
        membershipRole: member.role,
        flags: {
          organizationExpired: Boolean(
            organization.tokenEndDate && new Date() > organization.tokenEndDate,
          ),
          userDecommissioned: user.status === UserStatus.DECOMMISSIONED,
        },
      });
    }
    // ── End POOLED branch ─────────────────────────────────────────────────

    const wallet = await ensureCreditWallet({
      userId: user.id,
      organizationId: organization.id,
    });
    const refreshed = await refreshWalletIfNeeded(wallet, organization.id);

    const usage = await prisma.creditTransaction.groupBy({
      by: ["feature"],
      _sum: { amount: true },
      where: {
        walletId: refreshed.id,
        type: CreditTransactionType.DEBIT,
        createdAt: { gte: refreshed.lastResetAt },
      },
    });

    return NextResponse.json({
      billingModel: "INDIVIDUAL",
      organization: {
        id: organization.id,
        name: organization.name,
        tokensMonthly: organization.tokensMonthly,
        tokenStartDate: organization.tokenStartDate,
        tokenEndDate: organization.tokenEndDate,
      },
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        status: user.status,
      },
      credits: {
        remaining: calculateRemainingCredits(refreshed),
        monthly: refreshed.creditsMonthly,
        bonus: refreshed.bonusCredits,
        nextResetAt: refreshed.nextResetAt,
        usage,
      },
      plan: {
        id: "MANUAL",
        label: "Manual tokens",
        description: "Admin managed token pool",
        monthlyCredits: refreshed.creditsMonthly,
        perSeat: false,
      },
      membershipRole: (await prisma.organizationMember.findFirst({
        where: { organizationId: organization.id, userId: user.id, status: "ACTIVE" },
        select: { role: true },
      }))?.role ?? "STUDENT",
      memberPlanId: "MANUAL",
      flags: {
        organizationExpired: Boolean(
          organization.tokenEndDate && new Date() > organization.tokenEndDate,
        ),
        userDecommissioned: user.status === UserStatus.DECOMMISSIONED,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load credit summary.",
      logTag: "[credits/summary]",
    });
  }
}
