import { NextResponse } from "next/server";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { CreditTransactionType, OrganizationMemberStatus } from "@thorneai/db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await requireAdminPermission(PERMISSIONS.POOL_VIEW, id);

    const organization = await prisma.organization.findUnique({
      where: { id },
      select: {
        billingModel: true,
        tokenStartDate: true,
        creditPool: {
          select: {
            id: true,
            creditsTotal: true,
            creditsUsed: true,
            bonusCredits: true,
            overdraftPolicy: true,
          },
        },
      },
    });

    if (!organization) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (!organization.creditPool) {
      return NextResponse.json({ error: "No pool configured for this organization" }, { status: 404 });
    }

    // Parse optional date range query params: ?from=2026-03-01&to=2026-03-17
    const { searchParams } = new URL(request.url);
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");

    // If both from and to are provided, use custom range; otherwise use the contract start.
    const periodStart =
      fromParam && toParam
        ? new Date(fromParam)
        : organization.tokenStartDate;
    const periodEnd =
      fromParam && toParam ? new Date(toParam) : null;

    // Load all active members with user data and DEBIT transactions since periodStart.
    const members = await prisma.organizationMember.findMany({
      where: {
        organizationId: id,
        status: OrganizationMemberStatus.ACTIVE,
      },
      select: {
        id: true,
        userId: true,
        suspended: true,
        dailySessionLimitsOverride: true,
        maxConcurrentSessionsOverride: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
          },
        },
        creditTransactions: {
          where: {
            type: CreditTransactionType.DEBIT,
            createdAt: {
              gte: periodStart,
              ...(periodEnd ? { lte: periodEnd } : {}),
            },
          },
          select: {
            id: true,
            feature: true,
            amount: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    let totalCreditsUsed = 0;
    let totalRuns = 0;
    let activeMembers = 0;
    let inactiveMembers = 0;

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const memberData = members.map((member) => {
      // Build feature breakdown from transactions.
      // Transactions are ordered desc, so index 0 is the most recent.
      const featureBreakdown: Record<string, { runs: number; credits: number }> = {};
      const lastActiveAt = member.creditTransactions[0]?.createdAt ?? null;

      for (const tx of member.creditTransactions) {
        const key = tx.feature;
        if (!featureBreakdown[key]) {
          featureBreakdown[key] = { runs: 0, credits: 0 };
        }
        featureBreakdown[key].runs += 1;
        featureBreakdown[key].credits += tx.amount;
      }

      const runs = member.creditTransactions.length;
      totalRuns += runs;

      const creditsUsed = member.creditTransactions.reduce((sum, tx) => sum + tx.amount, 0);
      totalCreditsUsed += creditsUsed;

      if (runs > 0 || creditsUsed > 0) {
        activeMembers += 1;
      } else {
        inactiveMembers += 1;
      }

      return {
        memberId: member.id,
        userId: member.userId,
        name: member.user?.name ?? null,
        email: member.user?.email ?? null,
        userStatus: member.user?.status ?? null,
        suspended: member.suspended,
        dailySessionLimitsOverride: member.dailySessionLimitsOverride,
        maxConcurrentSessionsOverride: member.maxConcurrentSessionsOverride,
        creditsUsed,
        sessionsToday: member.creditTransactions.filter(
          (tx) => tx.createdAt >= todayStart,
        ).length,
        featureBreakdown,
        lastActiveAt: lastActiveAt ? lastActiveAt.toISOString() : null,
      };
    });

    return NextResponse.json({
      period: {
        from: periodStart.toISOString(),
        to: periodEnd ? periodEnd.toISOString() : null,
      },
      members: memberData,
      totals: {
        totalCreditsUsed,
        totalRuns,
        activeMembers,
        inactiveMembers,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load member usage.",
      logTag: "[admin/organizations][id]/members/usage[GET]",
    });
  }
}
