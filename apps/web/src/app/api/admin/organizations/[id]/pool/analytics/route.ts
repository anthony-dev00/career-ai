import { NextResponse } from "next/server";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { CreditTransactionType } from "@thorneai/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await requireAdminPermission(PERMISSIONS.POOL_VIEW, id);

    const organization = await prisma.organization.findUnique({
      where: { id },
      select: {
        tokenStartDate: true,
        tokenEndDate: true,
        billingModel: true,
        creditPool: {
          select: {
            creditsTotal: true,
            creditsUsed: true,
            bonusCredits: true,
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

    const periodStart = organization.tokenStartDate;

    // Load all DEBIT transactions in the current billing period.
    const transactions = await prisma.creditTransaction.findMany({
      where: {
        organizationId: id,
        type: CreditTransactionType.DEBIT,
        createdAt: { gte: periodStart },
      },
      select: {
        id: true,
        feature: true,
        amount: true,
        createdAt: true,
        memberId: true,
        member: {
          select: {
            user: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    // --- Daily spend aggregation ---
    const dailyMap = new Map<string, { credits: number; runs: number }>();
    for (const tx of transactions) {
      const date = tx.createdAt.toISOString().slice(0, 10); // "YYYY-MM-DD"
      const existing = dailyMap.get(date) ?? { credits: 0, runs: 0 };
      dailyMap.set(date, {
        credits: existing.credits + tx.amount,
        runs: existing.runs + 1,
      });
    }
    const dailySpend = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, { credits, runs }]) => ({ date, credits, runs }));

    // --- Feature distribution ---
    const featureMap = new Map<string, { credits: number; runs: number }>();
    for (const tx of transactions) {
      const existing = featureMap.get(tx.feature) ?? { credits: 0, runs: 0 };
      featureMap.set(tx.feature, {
        credits: existing.credits + tx.amount,
        runs: existing.runs + 1,
      });
    }
    const totalCredits = transactions.reduce((sum, tx) => sum + tx.amount, 0);
    const featureDistribution = Array.from(featureMap.entries())
      .map(([feature, { credits, runs }]) => ({
        feature,
        credits,
        runs,
        percent: totalCredits > 0 ? Math.round((credits / totalCredits) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.credits - a.credits);

    // --- Top users (top 10) ---
    const userMap = new Map<string, { name: string | null; email: string | null; credits: number; runs: number }>();
    for (const tx of transactions) {
      if (!tx.memberId) continue;
      const key = tx.memberId;
      const existing = userMap.get(key) ?? {
        name: tx.member?.user?.name ?? null,
        email: tx.member?.user?.email ?? null,
        credits: 0,
        runs: 0,
      };
      userMap.set(key, {
        ...existing,
        credits: existing.credits + tx.amount,
        runs: existing.runs + 1,
      });
    }
    const topUsers = Array.from(userMap.values())
      .sort((a, b) => b.credits - a.credits)
      .slice(0, 10)
      .map(({ name, credits, runs }) => ({ name, credits, runs }));

    // --- Burn rate projection ---
    const pool = organization.creditPool;
    const totalBudget = pool.creditsTotal + pool.bonusCredits;
    const consumed = Math.max(0, totalBudget - (pool.creditsTotal + pool.bonusCredits - pool.creditsUsed));
    const daysSinceStart = Math.max(1, Math.ceil((Date.now() - organization.tokenStartDate.getTime()) / 86_400_000));
    const avgDailyConsumption = consumed / daysSinceStart;
    const remaining = pool.creditsTotal + pool.bonusCredits - pool.creditsUsed;
    const daysUntilExhaustion = avgDailyConsumption > 0 ? Math.ceil(remaining / avgDailyConsumption) : null;
    const projectedExhaustionDate = daysUntilExhaustion
      ? new Date(Date.now() + daysUntilExhaustion * 86_400_000).toISOString().slice(0, 10)
      : null;

    // --- Weekly trend (last 4 weeks) ---
    const weeklyTrend: Array<{ weekStart: string; credits: number; runs: number }> = [];
    for (let i = 3; i >= 0; i--) {
      const weekStart = new Date(Date.now() - (i + 1) * 7 * 86_400_000);
      const weekEnd = new Date(Date.now() - i * 7 * 86_400_000);
      const weekDay = dailySpend.filter((d) => {
        const date = new Date(d.date);
        return date >= weekStart && date < weekEnd;
      });
      weeklyTrend.push({
        weekStart: weekStart.toISOString().slice(0, 10),
        credits: weekDay.reduce((sum, d) => sum + d.credits, 0),
        runs: weekDay.reduce((sum, d) => sum + d.runs, 0),
      });
    }

    return NextResponse.json({
      dailySpend,
      featureDistribution,
      topUsers,
      burnRate: {
        avgDailyConsumption: Math.round(avgDailyConsumption * 10) / 10,
        daysUntilExhaustion,
        projectedExhaustionDate,
      },
      weeklyTrend,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load pool analytics.",
      logTag: "[admin/organizations][id]/pool/analytics[GET]",
    });
  }
}
