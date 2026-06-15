import type { Prisma } from "@thorneai/db";

import { prisma } from "@/lib/prisma";

import {
  ConcurrencyLimitError,
  ContractExpiredError,
  MemberSuspendedError,
  RateLimitError,
} from "./errors";
import {
  DEFAULT_DAILY_SESSION_LIMITS,
  isRateLimitedFeature,
  SESSION_TABLE_MAP,
  TRANSACTION_RATE_LIMIT_FEATURES,
} from "./constants";

/**
 * Counts DEBIT transactions for a member/feature since the start of today.
 * Includes zero-amount debits (e.g., pooled fractional attempts) so rate-limit
 * counters stay aligned across billing models.
 */
function countTransactionalFeatureUsages(
  memberId: string,
  featureKey: string,
  todayStart: Date,
): Promise<number> {
  // Fractional features record one DEBIT row per invocation across billing
  // models. For pooled suggestion attempts, sub-credit calls write amount=0.
  return prisma.creditTransaction.count({
    where: {
      memberId,
      feature: featureKey,
      type: "DEBIT",
      createdAt: { gte: todayStart },
    },
  });
}

// ---------------------------------------------------------------------------
// Timezone helpers
// ---------------------------------------------------------------------------

/**
 * Returns the start of today (00:00:00.000) in the given IANA timezone,
 * represented as a UTC Date.
 */
export function startOfTodayInTimezone(timezone: string): Date {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")!.value;
  const month = parts.find((p) => p.type === "month")!.value;
  const day = parts.find((p) => p.type === "day")!.value;

  // Build midnight in UTC, then shift by the timezone offset so the resulting
  // UTC instant corresponds to 00:00 in the target timezone.
  const midnightUTC = new Date(`${year}-${month}-${day}T00:00:00Z`);
  const tzTime = new Date(
    midnightUTC.toLocaleString("en-US", { timeZone: timezone }),
  );
  const utcTime = new Date(
    midnightUTC.toLocaleString("en-US", { timeZone: "UTC" }),
  );
  const offsetMs = utcTime.getTime() - tzTime.getTime();

  return new Date(midnightUTC.getTime() + offsetMs);
}

/**
 * Returns the end of the given date's day (23:59:59.999) in the given IANA
 * timezone, represented as a UTC Date.
 */
export function endOfDayInTimezone(date: Date, timezone: string): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")!.value;
  const month = parts.find((p) => p.type === "month")!.value;
  const day = parts.find((p) => p.type === "day")!.value;

  const endOfDayUTC = new Date(`${year}-${month}-${day}T23:59:59.999Z`);
  const tzTime = new Date(
    endOfDayUTC.toLocaleString("en-US", { timeZone: timezone }),
  );
  const utcTime = new Date(
    endOfDayUTC.toLocaleString("en-US", { timeZone: "UTC" }),
  );
  const offsetMs = utcTime.getTime() - tzTime.getTime();

  return new Date(endOfDayUTC.getTime() + offsetMs);
}

/**
 * Returns the number of milliseconds until the next midnight in the given
 * IANA timezone.
 */
export function msUntilMidnight(timezone: string): number {
  const now = new Date();
  const todayStart = startOfTodayInTimezone(timezone);
  const tomorrowStart = new Date(
    todayStart.getTime() + 24 * 60 * 60 * 1000,
  );
  return Math.max(0, tomorrowStart.getTime() - now.getTime());
}

// ---------------------------------------------------------------------------
// Gate checks
// ---------------------------------------------------------------------------

/**
 * Throws `ContractExpiredError` if the organisation's POOLED contract has
 * passed its end date (evaluated in the org's timezone).
 */
export function checkContractExpiry(org: {
  billingModel: string;
  tokenEndDate: Date | null;
  timezone: string;
}): void {
  if (org.billingModel !== "POOLED") return;
  if (!org.tokenEndDate) return;

  const expiry = endOfDayInTimezone(org.tokenEndDate, org.timezone);

  if (Date.now() > expiry.getTime()) {
    throw new ContractExpiredError(org.tokenEndDate.toISOString().slice(0, 10));
  }
}

/**
 * Throws `MemberSuspendedError` if the member is suspended.
 */
export function checkMemberSuspended(member: {
  suspended: boolean;
}): void {
  if (member.suspended) {
    throw new MemberSuspendedError();
  }
}

/**
 * Throws `ConcurrencyLimitError` if the user already has too many active
 * sessions across all session-based modules.
 */
export async function checkConcurrencyLimit(
  userId: string,
  org: { maxConcurrentSessions: number },
  member: { maxConcurrentSessionsOverride: number | null },
): Promise<void> {
  const limit = member.maxConcurrentSessionsOverride ?? org.maxConcurrentSessions;
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  // Tighter window for "row exists but the user hasn't actually started
  // the work yet" — abandoned tabs from yesterday shouldn't punish today.
  const idleCutoff = new Date(Date.now() - 30 * 60 * 1000);

  // limit <= 0 means unlimited
  if (limit <= 0) return;

  // Live-session predicates per module. Extracted so the count and the
  // findFirst (used to surface the offending row in the error payload)
  // stay in sync. Each predicate must select every session that should
  // count against the cap and exclude every session that's terminal
  // (completed / failed) or unstarted past the idle cutoff.
  const cvWhere: Prisma.CVAnalysisSessionWhereInput = {
    userId,
    // Includes "pending" so just-uploaded analyses that haven't kicked
    // off processing yet still count.
    status: { in: ["pending", "processing"] },
    createdAt: { gte: cutoff },
  };
  const speechWhere: Prisma.SpeechCoachSessionWhereInput = {
    userId,
    started: true,
    endedAt: null,
    createdAt: { gte: cutoff },
  };
  const interviewWhere: Prisma.InterviewSessionWhereInput = {
    userId,
    endedAt: null,
    OR: [
      // Live runs: any time in the last 24h.
      { status: "active", createdAt: { gte: cutoff } },
      // Created-but-never-connected rows: only count if the row is
      // fresh enough that a real user could plausibly still be on the
      // setup screen. Otherwise abandoned tabs would block usage
      // indefinitely.
      { status: "created", createdAt: { gte: idleCutoff } },
    ],
  };
  const simulationWhere: Prisma.SimulationSessionWhereInput = {
    userId,
    OR: [
      // Live generation work: any time in the last 24h.
      {
        createdAt: { gte: cutoff },
        generationJob: { is: { status: { in: ["idle", "running"] } } },
      },
      // Session row exists but no generation job was ever created (worker
      // crash, queue failure between insert and enqueue). Mirror the
      // interview `"created"` window — only count these for 30min so an
      // orphaned row can't hold a concurrency slot for 24h.
      {
        createdAt: { gte: idleCutoff },
        generationJob: { is: null },
      },
    ],
    // TODO: also count sessions whose scenes are not all scored —
    // requires a join through SimulationTask → SimulationScene → score
    // rows; left as a follow-up.
  };
  const [cvCount, speechCount, interviewCount, simulationCount] =
    await Promise.all([
      prisma.cVAnalysisSession.count({ where: cvWhere }),
      prisma.speechCoachSession.count({ where: speechWhere }),
      prisma.interviewSession.count({ where: interviewWhere }),
      prisma.simulationSession.count({ where: simulationWhere }),
    ]);

  const total = cvCount + speechCount + interviewCount + simulationCount;

  if (total >= limit) {
    const activeSessions = (
      await Promise.all([
        prisma.cVAnalysisSession.findFirst({
          where: cvWhere,
          select: { id: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        }),
        prisma.speechCoachSession.findFirst({
          where: speechWhere,
          select: { id: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        }),
        prisma.interviewSession.findFirst({
          where: interviewWhere,
          select: { id: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        }),
        prisma.simulationSession.findFirst({
          where: simulationWhere,
          select: { id: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        }),
      ])
    )
      .map((session, index) => {
        if (!session) return null;
        const featureKey = [
          "cv_analysis",
          "speech_session",
          "ai_interview",
          "work_simulation",
        ][index];
        return {
          featureKey,
          sessionId: session.id,
          startedAt: session.createdAt,
        };
      })
      .filter(
        (session): session is {
          featureKey: string;
          sessionId: string;
          startedAt: Date;
        } => session !== null,
      )
      .sort((left, right) => right.startedAt.getTime() - left.startedAt.getTime());

    const mostRecentSession = activeSessions[0];

    throw new ConcurrencyLimitError(
      mostRecentSession
        ? {
            ...mostRecentSession,
            activeCount: total,
            limit,
          }
        : undefined,
    );
  }
}

/**
 * Throws `RateLimitError` if the user has exceeded the per-module or
 * cross-module daily session limit (evaluated in the org's timezone).
 *
 * `memberId` is the OrganizationMember id used for CreditTransaction lookups.
 */
export async function checkDailyRateLimit(
  userId: string,
  memberId: string,
  featureKey: string,
  org: { dailySessionLimits: unknown; timezone: string },
  member: { dailySessionLimitsOverride: unknown },
): Promise<void> {
  const memberLimits = member.dailySessionLimitsOverride as Record<
    string,
    number
  > | null;
  const orgLimits = org.dailySessionLimits as Record<string, number> | null;

  const effectiveLimit =
    memberLimits?.[featureKey] ??
    orgLimits?.[featureKey] ??
    DEFAULT_DAILY_SESSION_LIMITS[featureKey];

  // No limit configured or unlimited
  if (!effectiveLimit || effectiveLimit <= 0) return;

  const todayStart = startOfTodayInTimezone(org.timezone);

  // --- Per-module count ---------------------------------------------------
  let moduleCount: number;

  if (TRANSACTION_RATE_LIMIT_FEATURES.has(featureKey)) {
    moduleCount = await countTransactionalFeatureUsages(
      memberId,
      featureKey,
      todayStart,
    );
  } else if (featureKey in SESSION_TABLE_MAP) {
    const tableName = SESSION_TABLE_MAP[featureKey];
    const sessionTable = prisma as unknown as Record<
      string,
      { count: (args: unknown) => Promise<number> }
    >;
    moduleCount = await sessionTable[tableName].count({
      where: { userId, createdAt: { gte: todayStart } },
    });
  } else {
    // Unknown feature — skip rate limiting
    return;
  }

  if (moduleCount >= effectiveLimit) {
    throw new RateLimitError(
      featureKey,
      msUntilMidnight(org.timezone),
      false,
      {
        used: moduleCount,
        limit: effectiveLimit,
      },
    );
  }

  // --- Cross-module total -------------------------------------------------
  const totalLimit =
    memberLimits?.["total"] ??
    orgLimits?.["total"] ??
    DEFAULT_DAILY_SESSION_LIMITS["total"];

  if (!totalLimit || totalLimit <= 0) return;

  const [
    cvTotal,
    speechTotal,
    interviewTotal,
    simulationTotal,
    cvSuggestionTotal,
  ] = await Promise.all([
    prisma.cVAnalysisSession.count({
      where: { userId, createdAt: { gte: todayStart } },
    }),
    prisma.speechCoachSession.count({
      where: { userId, createdAt: { gte: todayStart } },
    }),
    prisma.interviewSession.count({
      where: { userId, createdAt: { gte: todayStart } },
    }),
    prisma.simulationSession.count({
      where: { userId, createdAt: { gte: todayStart } },
    }),
    countTransactionalFeatureUsages(
      memberId,
      "cv_builder_suggestion",
      todayStart,
    ),
  ]);

  const allTotal =
    cvTotal +
    speechTotal +
    interviewTotal +
    simulationTotal +
    cvSuggestionTotal;

  if (allTotal >= totalLimit) {
    throw new RateLimitError("total", msUntilMidnight(org.timezone), true, {
      used: allTotal,
      limit: totalLimit,
    });
  }
}

// ---------------------------------------------------------------------------
// Composite gate — the single entry point for session routes
// ---------------------------------------------------------------------------

/**
 * Runs all session gates in order: contract expiry, member suspension,
 * concurrency limit, and daily rate limit.
 *
 * Throws the first applicable error.
 */
export async function runSessionGates(opts: {
  userId: string;
  organizationId: string;
  featureKey: string;
}): Promise<void> {
  const { userId, organizationId, featureKey } = opts;

  if (!isRateLimitedFeature(featureKey)) {
    return;
  }

  const [org, member] = await Promise.all([
    prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: {
        billingModel: true,
        tokenEndDate: true,
        timezone: true,
        maxConcurrentSessions: true,
        dailySessionLimits: true,
      },
    }),
    prisma.organizationMember.findFirstOrThrow({
      where: { organizationId, userId },
      select: {
        id: true,
        suspended: true,
        maxConcurrentSessionsOverride: true,
        dailySessionLimitsOverride: true,
      },
    }),
  ]);

  // 1. Contract expiry (POOLED orgs only)
  checkContractExpiry(org);

  // 2. Member suspension
  checkMemberSuspended(member);

  // 3. Concurrency
  await checkConcurrencyLimit(userId, org, member);

  // 4. Daily rate limit
  await checkDailyRateLimit(userId, member.id, featureKey, org, member);
}
