import { redirect } from "next/navigation";
import { BillingModel, CreditTransactionType } from "@thorneai/db";
import { Activity, Battery, Gauge, Timer } from "lucide-react";

import {
  FeatureUsageChart,
  UsageTimelineChart,
} from "@/components/dashboard/token-usage-charts";
import { PooledUsagePage } from "@/components/usage/PooledUsagePage";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CREDIT_FEATURE_COST,
  CREDIT_FEATURE_LABELS,
} from "@/lib/credits/plans";
import type { CreditFeature } from "@/lib/credits/types";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import {
  calculateRemainingCredits,
  ensureCreditWallet,
  refreshWalletIfNeeded,
} from "@/lib/server/credits";
import { getMembershipForUser } from "@/lib/server/organizations";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type FeatureUsage = {
  feature: string;
  label: string;
  used: number;
  runs: number;
  unitCost: number | null;
};

type RunRow = {
  id: string;
  feature: string;
  label: string;
  tokens: number;
  createdAt: string;
  description: string | null;
  unitCost: number | null;
  sessionId: string | null;
  metadata: Record<string, unknown> | null;
};

type TimelinePoint = {
  label: string;
  tokens: number;
  cumulative: number;
};

const numberFormatter = new Intl.NumberFormat("en-US");
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});
const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function formatTokens(value: number) {
  return numberFormatter.format(value);
}

function formatDate(value: Date) {
  return dateFormatter.format(value);
}

function formatDateTime(iso: string) {
  return dateTimeFormatter.format(new Date(iso));
}

function formatDuration(ms: number) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  if (minutes && seconds) return `${minutes}m ${seconds}s`;
  if (minutes) return `${minutes}m`;
  return `${seconds}s`;
}

function formatBaseRate(feature: string, unitCost: number | null) {
  if (feature === "ai_interview") {
    return "≈2 TT / minute (duration-based)";
  }
  if (
    feature === "cv_builder_suggestion" ||
    feature === "cv_builder_script_generation"
  ) {
    return "0.1 TT / run (metered)";
  }
  if (unitCost === 0) return "No fixed debit";
  if (!unitCost) return "Dynamic";
  return `${unitCost} TT / run`;
}

function resolveFeatureLabel(feature: string) {
  const label = CREDIT_FEATURE_LABELS[feature as CreditFeature];
  if (label) return label;
  return feature
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function resolveUnitCost(feature: string) {
  if (feature === "ai_interview") {
    return null; // duration-based: ~2 TT / min (1 per 30s)
  }
  return CREDIT_FEATURE_COST[feature as CreditFeature] ?? 0;
}

function extractJobRole(meta: unknown): string | null {
  if (!meta || typeof meta !== "object") return null;
  const obj = meta as Record<string, unknown>;
  const direct = obj.job_role ?? obj.jobRole;
  if (typeof direct === "string") return direct;
  if (obj.dynamicVariables && typeof obj.dynamicVariables === "object") {
    const dyn = obj.dynamicVariables as Record<string, unknown>;
    const dynRole = dyn.job_role ?? dyn.jobRole;
    if (typeof dynRole === "string") return dynRole;
  }
  return null;
}

function buildFeatureList(grouped: FeatureUsage[]): FeatureUsage[] {
  const featureKeys = Object.keys(CREDIT_FEATURE_LABELS) as CreditFeature[];
  const known = featureKeys.map((feature) => {
    const match = grouped.find((row) => row.feature === feature);
    return {
      feature,
      label: CREDIT_FEATURE_LABELS[feature],
      used: match?.used ?? 0,
      runs: match?.runs ?? 0,
      unitCost: resolveUnitCost(feature),
    };
  });

  const extras = grouped.filter(
    (row) => !(featureKeys as string[]).includes(row.feature),
  );

  return [...known, ...extras];
}

function buildTimeline(runs: RunRow[]): TimelinePoint[] {
  if (!runs.length) return [];
  const daily = new Map<string, { tokens: number }>();

  for (const run of runs) {
    const key = run.createdAt.slice(0, 10);
    daily.set(key, daily.get(key) ?? { tokens: 0 });
    const row = daily.get(key);
    if (row) {
      row.tokens += run.tokens;
    }
  }

  const sorted = Array.from(daily.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  let cumulative = 0;
  return sorted.map(([key, value]) => {
    cumulative += value.tokens;
    return {
      label: formatDate(new Date(key)),
      tokens: value.tokens,
      cumulative,
    };
  });
}

export default async function UsagePage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const membership = await getMembershipForUser(session.user.id);
  const organization = membership.organization;

  // ── POOLED billing: show usage-only view ─────────────────────────────
  if (organization.billingModel === BillingModel.POOLED) {
    const creditPool = await prisma.creditPool.findUnique({
      where: { organizationId: organization.id },
    });

    if (!creditPool) {
      // Don't fall through to the individual page — that would expose token data.
      return (
        <div className="flex min-h-screen items-center justify-center">
          <p className="text-sm text-muted-foreground">
            Usage data is being set up. Please check back shortly.
          </p>
        </div>
      );
    }

    if (creditPool) {
      const periodStart = organization.tokenStartDate;

      const [featureGroups, recentTransactions] = await prisma.$transaction([
        prisma.creditTransaction.groupBy({
          by: ["feature"],
          _count: { _all: true },
          orderBy: { feature: "asc" },
          where: {
            organizationId: organization.id,
            memberId: membership.id,
            type: CreditTransactionType.DEBIT,
            ...(periodStart ? { createdAt: { gte: periodStart } } : {}),
          },
        }),
        prisma.creditTransaction.findMany({
          where: {
            organizationId: organization.id,
            memberId: membership.id,
            type: CreditTransactionType.DEBIT,
            ...(periodStart ? { createdAt: { gte: periodStart } } : {}),
          },
          orderBy: { createdAt: "desc" },
          take: 15,
        }),
      ]);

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

      // Enrich recent transactions with session titles
      const extractSessionId = (metadata: unknown): string | null => {
        if (metadata && typeof metadata === "object" && metadata !== null) {
          const maybe = metadata as Record<string, unknown>;
          const value = maybe.sessionId ?? maybe.session_id;
          if (typeof value === "string") return value;
        }
        return null;
      };

      const sessionIdsByFeature: Record<string, string[]> = {};
      for (const tx of recentTransactions) {
        const sid = extractSessionId((tx as { metadata?: unknown }).metadata);
        if (sid) {
          if (!sessionIdsByFeature[tx.feature]) sessionIdsByFeature[tx.feature] = [];
          sessionIdsByFeature[tx.feature].push(sid);
        }
      }

      const [simulationSessions, cvSessions, speechSessions, interviewSessions] = await prisma.$transaction([
        prisma.simulationSession.findMany({
          where: { id: { in: sessionIdsByFeature["work_simulation"] ?? [] } },
          select: { id: true, cluster: true, role: true, name: true },
        }),
        prisma.cVAnalysisSession.findMany({
          where: { id: { in: sessionIdsByFeature["cv_analysis"] ?? [] } },
          select: { id: true, fileName: true },
        }),
        prisma.speechCoachSession.findMany({
          where: { id: { in: sessionIdsByFeature["speech_session"] ?? [] } },
          select: { id: true, title: true },
        }),
        prisma.interviewSession.findMany({
          where: { id: { in: sessionIdsByFeature["ai_interview"] ?? [] } },
          select: { id: true, metadata: true },
        }),
      ]);

      const simulationMap = new Map(simulationSessions.map((s) => [s.id, s]));
      const cvMap = new Map(cvSessions.map((s) => [s.id, s]));
      const speechMap = new Map(speechSessions.map((s) => [s.id, s]));
      const interviewMap = new Map(interviewSessions.map((s) => [s.id, s]));

      const recentSessions = recentTransactions.map((tx) => {
        const sessionId = extractSessionId((tx as { metadata?: unknown }).metadata) ?? "";
        let title = resolveFeatureLabel(tx.feature);

        if (tx.feature === "work_simulation") {
          const sim = simulationMap.get(sessionId);
          const parts = ["Work Simulation"];
          if (sim?.cluster) parts.push(`for ${sim.cluster}`);
          if (sim?.role) parts.push(`- ${sim.role}`);
          if (sim?.name) parts.push(`· ${sim.name}`);
          title = parts.join(" ").trim();
        } else if (tx.feature === "speech_session") {
          const speech = speechMap.get(sessionId);
          title = speech?.title ? `Speech Analysis · ${speech.title}` : "Speech Analysis";
        } else if (tx.feature === "cv_analysis") {
          const cv = cvMap.get(sessionId);
          title = cv?.fileName ? `Resume Analysis for ${cv.fileName}` : (tx.description ?? "Resume Analysis");
        } else if (tx.feature === "ai_interview") {
          const interview = interviewMap.get(sessionId);
          const role = extractJobRole(interview?.metadata ?? (tx as { metadata?: unknown }).metadata);
          title = role ? `AI Interview for ${role}` : "AI Interview";
        }

        return {
          id: tx.id,
          feature: tx.feature,
          title,
          status: "COMPLETED",
          date: tx.createdAt.toISOString(),
        };
      });

      return (
        <PooledUsagePage
          totalRuns={totalRuns}
          featureCounts={featureCounts}
          recentSessions={recentSessions}
        />
      );
    }
  }
  // ── End POOLED branch ────────────────────────────────────────────────

  const wallet = await ensureCreditWallet({
    userId: session.user.id,
    organizationId: organization.id,
  });
  const refreshedWallet = await refreshWalletIfNeeded(wallet, organization.id);

  const windowStart = refreshedWallet.lastResetAt;
  const windowEnd = refreshedWallet.nextResetAt;

  const [transactions, groupedUsage] = await prisma.$transaction([
    prisma.creditTransaction.findMany({
      where: {
        walletId: refreshedWallet.id,
        type: CreditTransactionType.DEBIT,
        createdAt: { gte: windowStart },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.creditTransaction.groupBy({
      by: ["feature"],
      where: {
        walletId: refreshedWallet.id,
        type: CreditTransactionType.DEBIT,
        createdAt: { gte: windowStart },
      },
      orderBy: {
        feature: "asc",
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);

  const extractSessionId = (metadata: unknown): string | null => {
    if (metadata && typeof metadata === "object" && metadata !== null) {
      const maybe = metadata as Record<string, unknown>;
      const value = maybe.sessionId ?? maybe.session_id;
      if (typeof value === "string") return value;
    }
    return null;
  };

  const runs: RunRow[] = transactions.map((tx) => {
    const metadata = (tx as { metadata?: unknown }).metadata;
    return {
      id: tx.id,
      feature: tx.feature,
      label: resolveFeatureLabel(tx.feature),
      tokens: tx.amount,
      createdAt: tx.createdAt.toISOString(),
      description: tx.description,
      unitCost: resolveUnitCost(tx.feature),
      sessionId: extractSessionId(metadata),
      metadata:
        metadata && typeof metadata === "object"
          ? (metadata as Record<string, unknown>)
          : null,
    };
  });

  const simulationIds = runs
    .filter((run) => run.feature === "work_simulation" && run.sessionId)
    .map((run) => run.sessionId) as string[];
  const cvSessionIds = runs
    .filter((run) => run.feature === "cv_analysis" && run.sessionId)
    .map((run) => run.sessionId) as string[];
  const speechSessionIds = runs
    .filter((run) => run.feature === "speech_session" && run.sessionId)
    .map((run) => run.sessionId) as string[];
  const interviewSessionIds = runs
    .filter((run) => run.feature === "ai_interview" && run.sessionId)
    .map((run) => run.sessionId) as string[];

  const [simulationSessions, cvSessions, speechSessions, interviewSessions] =
    await prisma.$transaction([
      prisma.simulationSession.findMany({
        where: { id: { in: simulationIds } },
        select: { id: true, cluster: true, role: true, name: true },
      }),
      prisma.cVAnalysisSession.findMany({
        where: { id: { in: cvSessionIds } },
        select: { id: true, fileName: true },
      }),
      prisma.speechCoachSession.findMany({
        where: { id: { in: speechSessionIds } },
        select: { id: true, title: true },
      }),
      prisma.interviewSession.findMany({
        where: { id: { in: interviewSessionIds } },
        select: { id: true, metadata: true },
      }),
    ]);

  const simulationMap = new Map(simulationSessions.map((s) => [s.id, s]));
  const cvMap = new Map(cvSessions.map((s) => [s.id, s]));
  const speechMap = new Map(speechSessions.map((s) => [s.id, s]));
  const interviewMap = new Map(interviewSessions.map((s) => [s.id, s]));

  const totalRunTokens = runs.reduce((sum, run) => sum + run.tokens, 0);
  const featureUsage = buildFeatureList(
    groupedUsage.map((row) => {
      const runsCount =
        row._count && typeof row._count === "object"
          ? ((row._count as { _all?: number })._all ?? 0)
          : typeof row._count === "number"
            ? row._count
            : 0;

      return {
        feature: row.feature,
        label: resolveFeatureLabel(row.feature),
        used: row._sum?.amount ?? 0,
        runs: runsCount,
        unitCost: resolveUnitCost(row.feature),
      };
    }),
  );

  const tokensAllocated = Math.max(
    0,
    refreshedWallet.creditsMonthly + refreshedWallet.bonusCredits,
  );
  const tokensUsed = Math.max(0, refreshedWallet.creditsUsed);
  const tokensRemaining = calculateRemainingCredits(refreshedWallet);
  const remainingPercent =
    tokensAllocated > 0
      ? Math.round((tokensRemaining / tokensAllocated) * 100)
      : 0;
  const totalRuns = runs.length;
  const featureProgressBase = totalRunTokens > 0 ? totalRunTokens : tokensUsed;
  const averageRunCost = totalRuns ? totalRunTokens / totalRuns : 0;
  const heaviestRun = runs.reduce<RunRow | null>(
    (max, run) => (max === null || run.tokens > max.tokens ? run : max),
    null,
  );

  const perFeatureChartData = featureUsage
    .filter((row) => row.used > 0)
    .map((row) => ({
      label: row.label,
      used: row.used,
      runs: row.runs,
    }));

  const timeline = buildTimeline(
    [...runs].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  );
  const breakdownFeatures: CreditFeature[] = [
    "cv_analysis",
    "speech_session",
    "work_simulation",
    "ai_interview",
  ];
  const breakdownItems = breakdownFeatures.map((feature) => {
    const match = featureUsage.find((row) => row.feature === feature);
    const used = match?.used ?? 0;
    const runsCount = match?.runs ?? 0;
    const unitCost = match?.unitCost ?? resolveUnitCost(feature);
    const percent =
      featureProgressBase > 0
        ? Math.min(100, (used / featureProgressBase) * 100)
        : 0;

    return {
      feature,
      label: resolveFeatureLabel(feature),
      used,
      runs: runsCount,
      unitCost,
      percent,
    };
  });
  const daysUntilReset = Math.max(
    0,
    Math.ceil((windowEnd.getTime() - Date.now()) / 86_400_000),
  );

  const displayRuns = runs.map((run) => {
    const sessionId = run.sessionId ?? "";
    let displayTitle = run.label;

    switch (run.feature as CreditFeature) {
      case "work_simulation": {
        const sim = simulationMap.get(sessionId);
        const cluster = sim?.cluster;
        const role = sim?.role;
        const name = sim?.name;
        const parts = ["Work Simulation"];
        if (cluster) parts.push(`for ${cluster}`);
        if (role) parts.push(`- ${role}`);
        if (name) parts.push(`· ${name}`);
        displayTitle = parts.join(" ").trim();
        break;
      }
      case "speech_session": {
        const speech = speechMap.get(sessionId);
        displayTitle = speech?.title
          ? `Speech Analysis · ${speech.title}`
          : "Speech Analysis";
        break;
      }
      case "cv_analysis": {
        const cv = cvMap.get(sessionId);
        displayTitle = cv?.fileName
          ? `Resume Analysis for ${cv.fileName}`
          : (run.description ?? "Resume Analysis");
        break;
      }
      case "ai_interview": {
        const interview = interviewMap.get(sessionId);
        const durationMs =
          run.metadata && typeof run.metadata.durationMs === "number"
            ? run.metadata.durationMs
            : null;
        const durationLabel = durationMs ? formatDuration(durationMs) : null;
        const role = extractJobRole(interview?.metadata ?? run.metadata);
        displayTitle = "AI Interview";
        if (role) displayTitle += ` for ${role}`;
        if (durationLabel) displayTitle += ` · ${durationLabel}`;
        break;
      }
      default:
        displayTitle = run.description ?? run.label;
    }

    return { ...run, displayTitle };
  });

  const windowLabel = `${formatDate(windowStart)} → ${formatDate(windowEnd)}`;
  const spendThisWindow = totalRunTokens > 0 ? totalRunTokens : tokensUsed;
  const featureSummary = (
    <span className="rounded-full bg-[#eef2ff] px-3 py-1 text-xs font-semibold text-[#335dd3]">
      {formatTokens(spendThisWindow)} TT
    </span>
  );
  const timelineSummary = (
    <span className="rounded-full border border-white/70 bg-white/70 px-3 py-1 text-xs font-semibold text-slate-600">
      {windowLabel}
    </span>
  );
  return (
    <div className="min-h-screen bg-[#f4f7fb]">
      <div className="relative px-4 pb-12 pt-8 md:px-6">
        <div className="pointer-events-none absolute -top-[520px] left-1/2 h-[820px] w-[820px] -translate-x-1/2 rounded-full bg-[#e7edff] opacity-80 blur-3xl" />

        <div className="relative z-10 space-y-6">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <h1 className="text-2xl font-semibold text-slate-900 md:text-3xl">
                Thorne Tokens usage
              </h1>
              <p className="text-sm text-slate-600 md:text-base">
                Track how your organization is spending tokens this billing
                window.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
              <span className="flex items-center gap-1.5 rounded-full border border-white/70 bg-white/70 px-3 py-1 shadow-sm">
                Window {windowLabel}
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-white/70 bg-white/70 px-3 py-1 shadow-sm">
                <Timer className="h-3.5 w-3.5" />
                Resets in {daysUntilReset}{" "}
                {daysUntilReset === 1 ? "day" : "days"}
              </span>
            </div>
          </header>

          <section className="rounded-[12px] border border-white/50 bg-white/65 p-4 backdrop-blur-[15px]">
            <p className="text-sm font-semibold text-slate-900">
              Builder token consumption
            </p>
            <p className="mt-1 text-sm text-slate-600">
              CV builder AI suggestions and CV script/PDF generations consume
              0.1 Thorne Token per run. Charges are metered and reflected in
              usage history.
            </p>
          </section>

          <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {/* Card 1: Remaining Tokens - Navy/Blue Gradient */}
            <div className="relative overflow-hidden rounded-[12px] border-2 border-white/50 bg-linear-to-t from-[#1e3a8a] to-[#335dd3] p-5 backdrop-blur-[15px]">
              {/* Decorative glow */}
              <div className="pointer-events-none absolute -bottom-[80px] left-1/2 h-[220px] w-[220px] -translate-x-1/2 rounded-full bg-white/10 blur-3xl" />
              {/* Icon */}
              <div className="relative flex h-12 w-12 items-center justify-center rounded-lg bg-white/10 backdrop-blur-sm">
                <Battery className="h-6 w-6 text-white" />
              </div>
              {/* Content */}
              <div className="relative mt-3 flex flex-1 flex-col justify-center gap-4 text-white">
                <p className="text-base font-medium leading-relaxed">
                  Remaining Tokens
                </p>
                <p className="leading-none">
                  <span className="text-3xl font-semibold tracking-tight">
                    {formatTokens(tokensRemaining)}
                  </span>
                  <span className="text-base font-normal opacity-90">
                    /{formatTokens(tokensAllocated)}
                  </span>
                </p>
                <div className="flex flex-wrap gap-4 text-sm">
                  <p>
                    <span className="opacity-90">Used: </span>
                    <span className="font-semibold">
                      {formatTokens(tokensUsed)} TT
                    </span>
                  </p>
                  <p>
                    <span className="opacity-90">
                      {tokensRemaining < 0 ? "Overdrawn: " : "Remaining: "}
                    </span>
                    <span className="font-bold">
                      {tokensRemaining < 0
                        ? `${formatTokens(Math.abs(tokensRemaining))} TT`
                        : `${remainingPercent}%`}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Card 2: Run Spend - Glass Card */}
            <div className="relative overflow-hidden rounded-[12px] border-2 border-white/50 bg-white/60 p-5 backdrop-blur-[15px]">
              {/* Decorative glow */}
              <div className="pointer-events-none absolute left-1/2 top-[78px] h-[320px] w-[320px] -translate-x-1/2 rounded-full bg-[#e4e7fb]/50 blur-3xl" />
              {/* Icon */}
              <div className="relative flex h-12 w-12 items-center justify-center rounded-lg bg-[#2563eb]">
                <Activity className="h-6 w-6 text-white" />
              </div>
              {/* Content */}
              <div className="relative mt-3 flex flex-1 flex-col justify-center gap-4">
                <p className="text-base font-medium text-slate-700">Run Spend</p>
                <p className="leading-none tracking-tight">
                  <span className="text-3xl font-semibold text-[#335dd3]">
                    {averageRunCost.toFixed(3)}
                  </span>
                  <span className="ml-1 text-base font-medium text-slate-500">
                    tokens/Run (avg)
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                  <span>Largest:</span>
                  <span className="font-semibold">
                    {heaviestRun
                      ? `${formatTokens(heaviestRun.tokens)}TT`
                      : "—"}
                  </span>
                  {heaviestRun && (
                    <>
                      <span className="h-3 w-3 rounded-full bg-[#335dd3]" />
                      <span className="font-medium">{heaviestRun.label}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Card 3: Breakdown - 2x2 Grid */}
            <div className="relative overflow-hidden rounded-[12px] border-2 border-white/50 bg-white/60 p-5 backdrop-blur-[15px]">
              {/* Decorative glow */}
              <div className="pointer-events-none absolute left-1/2 top-[78px] h-[320px] w-[320px] -translate-x-1/2 rounded-full bg-[#fbbf24]/20 blur-3xl" />
              {/* Icon */}
              <div className="relative flex h-12 w-12 items-center justify-center rounded-lg bg-[#fbbf24]">
                <Gauge className="h-6 w-6 text-white" />
              </div>
              {/* 2x2 Grid of feature metrics */}
              <div className="relative mt-3 grid grid-cols-2 gap-3">
                {breakdownItems.map((item) => (
                  <div
                    key={item.feature}
                    className="flex flex-col justify-center gap-1 rounded-[12px] border border-white/50 bg-white/30 p-3"
                  >
                    <p className="text-xs font-normal text-slate-700">
                      {item.label}
                    </p>
                    {item.feature === "ai_interview" ? (
                      <div className="flex items-center gap-1">
                        <span className="text-sm font-medium text-slate-700">
                          Dynamic
                        </span>
                        <span className="h-2 w-2 rounded-full bg-[#335dd3]" />
                        <span className="text-xs text-slate-700">2TT/min</span>
                      </div>
                    ) : (
                      <p className="text-sm font-medium text-slate-700">
                        {formatTokens(item.used)}TT
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="grid gap-5 lg:grid-cols-2">
            <FeatureUsageChart data={timeline} summary={featureSummary} />
            <UsageTimelineChart
              data={perFeatureChartData}
              summary={timelineSummary}
            />
          </section>

          <section className="relative overflow-hidden rounded-[12px] border border-white/50 bg-white/60 backdrop-blur-[15px]">
            {/* Decorative glow */}
            <div className="pointer-events-none absolute left-1/2 top-[388px] h-[916px] w-[916px] -translate-x-1/2 rounded-full bg-[#e4e7fb]/30 blur-3xl" />
            <div className="relative p-4 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold tracking-tight text-slate-900">
                    Usage History
                  </p>
                  <p className="text-sm text-slate-600">
                    Detailed list of runs that have consumed Thorne Tokens.
                  </p>
                </div>
              </div>
              <div className="mt-5 h-px w-full bg-slate-200/60" />
              <div className="mt-6">
                <Table className="text-sm">
                  <TableHeader className="text-xs uppercase tracking-wider text-slate-500">
                    <TableRow className="border-b border-slate-200/60">
                      <TableHead className="py-4 font-medium">Run</TableHead>
                      <TableHead className="py-4 font-medium">
                        Feature
                      </TableHead>
                      <TableHead className="py-4 font-medium">Tokens</TableHead>
                      <TableHead className="py-4 font-medium">
                        Base rate
                      </TableHead>
                      <TableHead className="py-4 font-medium">Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayRuns.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-10 text-center text-slate-500"
                        >
                          No runs have been billed in this window yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      displayRuns.map((run) => (
                        <TableRow
                          key={run.id}
                          className="border-b border-slate-200/40"
                        >
                          <TableCell className="py-5">
                            <span className="font-medium text-slate-900">
                              {run.displayTitle}
                            </span>
                          </TableCell>
                          <TableCell className="py-5 text-slate-600">
                            {run.label}
                          </TableCell>
                          <TableCell className="py-5 font-medium text-slate-900">
                            {formatTokens(run.tokens)} TT
                          </TableCell>
                          <TableCell className="py-5 text-slate-600">
                            {formatBaseRate(run.feature, run.unitCost)}
                          </TableCell>
                          <TableCell className="py-5 text-slate-600">
                            {formatDateTime(run.createdAt)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
