import { AlertType, AlertSeverity, Prisma } from "@thorneai/db";
import { prisma } from "@/lib/prisma";
import { calculatePoolRemaining } from "@/lib/server/pool-credits";

// Threshold levels for pool usage alerts
const POOL_THRESHOLDS = [
  { percent: 75, severity: "INFO" as const, label: "75%" },
  { percent: 50, severity: "WARNING" as const, label: "50%" },
  { percent: 25, severity: "WARNING" as const, label: "25%" },
  { percent: 10, severity: "CRITICAL" as const, label: "10%" },
  { percent: 0, severity: "CRITICAL" as const, label: "0%" },
];

const CONTRACT_EXPIRY_THRESHOLDS = [
  { days: 30, severity: "INFO" as const },
  { days: 7, severity: "WARNING" as const },
  { days: 1, severity: "CRITICAL" as const },
];

async function upsertAlert(
  orgId: string,
  alertType: AlertType,
  thresholdKey: string,
  data: {
    severity: AlertSeverity;
    title: string;
    message: string;
    userId?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  // Check if an ACTIVE alert of same type+threshold already exists
  const existing = await prisma.usageAlert.findFirst({
    where: {
      organizationId: orgId,
      alertType,
      status: "ACTIVE",
      metadata: { path: ["thresholdKey"], equals: thresholdKey },
    },
  });

  if (existing) return; // Already active, don't duplicate

  await prisma.usageAlert.create({
    data: {
      organizationId: orgId,
      alertType,
      severity: data.severity,
      title: data.title,
      message: data.message,
      userId: data.userId,
      metadata: { thresholdKey, ...data.metadata } as Prisma.InputJsonObject,
    },
  });
}

async function resolveAlerts(
  orgId: string,
  alertType: AlertType,
  thresholdKey?: string,
): Promise<void> {
  await prisma.usageAlert.updateMany({
    where: {
      organizationId: orgId,
      alertType,
      status: "ACTIVE",
      ...(thresholdKey
        ? { metadata: { path: ["thresholdKey"], equals: thresholdKey } }
        : {}),
    },
    data: {
      status: "RESOLVED",
      resolvedAt: new Date(),
    },
  });
}

async function generatePoolThresholdAlerts(orgId: string): Promise<void> {
  const pool = await prisma.creditPool.findUnique({
    where: { organizationId: orgId },
    select: { creditsTotal: true, creditsUsed: true, bonusCredits: true },
  });
  if (!pool) return;

  const remaining = calculatePoolRemaining(pool);
  const total = pool.creditsTotal + pool.bonusCredits;
  if (total <= 0) return;

  const usedPercent = Math.round(((total - remaining) / total) * 100);

  for (const threshold of POOL_THRESHOLDS) {
    const thresholdKey = `pool_${threshold.percent}`;
    if (usedPercent >= (100 - threshold.percent)) {
      await upsertAlert(orgId, "POOL_THRESHOLD", thresholdKey, {
        severity: threshold.severity,
        title: threshold.percent === 0
          ? "Credit pool exhausted"
          : `Pool usage at ${100 - threshold.percent}%`,
        message: threshold.percent === 0
          ? `The credit pool has been fully consumed. ${remaining.toLocaleString()} credits remaining.`
          : `The credit pool has used ${usedPercent}% of its budget. ${remaining.toLocaleString()} credits remaining.`,
        metadata: { usedPercent, remaining, total },
      });
    } else {
      // Condition no longer true — resolve if active
      await resolveAlerts(orgId, "POOL_THRESHOLD", thresholdKey);
    }
  }
}

async function generateBurnRateAlert(orgId: string): Promise<void> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { tokenStartDate: true, tokenEndDate: true },
  });
  if (!org?.tokenEndDate) return;

  const pool = await prisma.creditPool.findUnique({
    where: { organizationId: orgId },
    select: { creditsTotal: true, creditsUsed: true, bonusCredits: true },
  });
  if (!pool) return;

  const remaining = calculatePoolRemaining(pool);
  const daysSinceStart = Math.max(
    1,
    Math.ceil((Date.now() - org.tokenStartDate.getTime()) / 86_400_000),
  );
  const total = pool.creditsTotal + pool.bonusCredits;
  const consumed = Math.max(0, total - remaining);
  const avgDaily = consumed / daysSinceStart;

  if (avgDaily <= 0) {
    await resolveAlerts(orgId, "BURN_RATE");
    return;
  }

  const daysUntilExhaustion = Math.ceil(remaining / avgDaily);
  const daysUntilContractEnd = Math.ceil(
    (org.tokenEndDate.getTime() - Date.now()) / 86_400_000,
  );

  const thresholdKey = "burn_rate_exceeds_contract";

  // Alert if pool will exhaust more than 30 days before contract end
  if (daysUntilExhaustion < daysUntilContractEnd - 30) {
    await upsertAlert(orgId, "BURN_RATE", thresholdKey, {
      severity: "WARNING",
      title: "High burn rate detected",
      message: `At the current consumption rate, the pool will exhaust in ~${daysUntilExhaustion} days, which is ${daysUntilContractEnd - daysUntilExhaustion} days before contract end.`,
      metadata: { avgDaily: Math.round(avgDaily * 10) / 10, daysUntilExhaustion, daysUntilContractEnd },
    });
  } else {
    await resolveAlerts(orgId, "BURN_RATE", thresholdKey);
  }
}

async function generateContractExpiryAlerts(orgId: string): Promise<void> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { tokenEndDate: true },
  });
  if (!org?.tokenEndDate) return;

  const daysUntilEnd = Math.ceil(
    (org.tokenEndDate.getTime() - Date.now()) / 86_400_000,
  );

  for (const threshold of CONTRACT_EXPIRY_THRESHOLDS) {
    const thresholdKey = `contract_expiry_${threshold.days}d`;
    if (daysUntilEnd <= threshold.days && daysUntilEnd >= 0) {
      await upsertAlert(orgId, "CONTRACT_EXPIRY", thresholdKey, {
        severity: threshold.severity,
        title: daysUntilEnd === 0
          ? "Contract expires today"
          : `Contract expires in ${daysUntilEnd} day${daysUntilEnd === 1 ? "" : "s"}`,
        message: `The organization's contract ends on ${org.tokenEndDate.toISOString().slice(0, 10)}.`,
        metadata: { daysUntilEnd, contractEnd: org.tokenEndDate.toISOString() },
      });
    } else if (daysUntilEnd > threshold.days) {
      await resolveAlerts(orgId, "CONTRACT_EXPIRY", thresholdKey);
    }
  }
}

async function generateUserAnomalyAlerts(orgId: string): Promise<void> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { tokenStartDate: true },
  });
  if (!org) return;

  // 7-day warm-up: skip anomaly detection if org is less than 7 days old
  const daysSinceStart = Math.ceil(
    (Date.now() - org.tokenStartDate.getTime()) / 86_400_000,
  );
  if (daysSinceStart < 7) return;

  // Get per-member consumption totals
  const memberTotals = await prisma.creditTransaction.groupBy({
    by: ["memberId"],
    where: {
      organizationId: orgId,
      type: "DEBIT",
      memberId: { not: null },
    },
    _sum: { amount: true },
  });

  if (memberTotals.length < 2) return; // Need at least 2 members for comparison

  const amounts = memberTotals.map((m) => m._sum.amount ?? 0);
  const avgConsumption = amounts.reduce((a, b) => a + b, 0) / amounts.length;

  if (avgConsumption <= 0) return;

  // Flag users consuming > 3x the average
  for (const member of memberTotals) {
    const consumed = member._sum.amount ?? 0;
    const thresholdKey = `user_anomaly_${member.memberId}`;

    if (consumed > avgConsumption * 3) {
      // Look up the member to get userId
      const memberRecord = await prisma.organizationMember.findUnique({
        where: { id: member.memberId! },
        select: { userId: true, user: { select: { name: true, email: true } } },
      });

      await upsertAlert(orgId, "USER_ANOMALY", thresholdKey, {
        severity: "WARNING",
        title: `Unusual consumption: ${memberRecord?.user?.name ?? memberRecord?.user?.email ?? "Unknown"}`,
        message: `This user has consumed ${consumed.toLocaleString()} credits (${Math.round(consumed / avgConsumption)}x the org average of ${Math.round(avgConsumption).toLocaleString()}).`,
        userId: memberRecord?.userId ?? undefined,
        metadata: { memberId: member.memberId, consumed, avgConsumption: Math.round(avgConsumption), ratio: Math.round((consumed / avgConsumption) * 10) / 10 },
      });
    } else {
      await resolveAlerts(orgId, "USER_ANOMALY", thresholdKey);
    }
  }
}

/**
 * Generate/resolve all alerts for an organization.
 * Called lazily on the alerts GET endpoint.
 */
export async function generateAlerts(orgId: string): Promise<void> {
  await Promise.all([
    generatePoolThresholdAlerts(orgId),
    generateBurnRateAlert(orgId),
    generateContractExpiryAlerts(orgId),
    generateUserAnomalyAlerts(orgId),
  ]);
}
