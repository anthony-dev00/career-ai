type RateLimitScope = "module" | "total";

type ActiveSessionDetails = {
  featureKey: string;
  sessionId: string;
  startedAt: Date;
  activeCount: number;
  limit: number;
};

const FEATURE_LABELS: Record<string, string> = {
  cv_analysis: "Resume analysis",
  speech_session: "Speech Coach",
  ai_interview: "AI Interview",
  work_simulation: "Work Simulation",
  cv_builder_suggestion: "Resume suggestions",
  total: "overall practice",
};

function getFeatureLabel(featureKey: string): string {
  return FEATURE_LABELS[featureKey] ?? featureKey.replace(/_/g, " ");
}

function formatResetWindow(resetsIn: number): string {
  const totalMinutes = Math.max(1, Math.ceil(resetsIn / 60_000));
  if (totalMinutes < 60) {
    return `${totalMinutes} minute${totalMinutes === 1 ? "" : "s"}`;
  }

  const totalHours = Math.ceil(totalMinutes / 60);
  return `${totalHours} hour${totalHours === 1 ? "" : "s"}`;
}

function formatElapsedWindow(startedAt: Date): string {
  const elapsedMs = Math.max(60_000, Date.now() - startedAt.getTime());
  const totalMinutes = Math.floor(elapsedMs / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes} minute${totalMinutes === 1 ? "" : "s"}`;
  }

  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) {
    return `${totalHours} hour${totalHours === 1 ? "" : "s"}`;
  }

  const totalDays = Math.floor(totalHours / 24);
  return `${totalDays} day${totalDays === 1 ? "" : "s"}`;
}

export class PoolExhaustedError extends Error {
  constructor() {
    super("Your organization's credit pool is exhausted. Contact your admin.");
    this.name = "PoolExhaustedError";
  }
}

/** @deprecated Replaced by RateLimitError in contract-pool model */
export class UserCapReachedError extends Error {
  public readonly resetsAt: Date | null;

  constructor(resetsAt: Date | null = null) {
    super(
      "You've reached your monthly usage limit. Contact your admin to adjust your limit or wait for the next period."
    );
    this.name = "UserCapReachedError";
    this.resetsAt = resetsAt;
  }
}

export class RateLimitError extends Error {
  public readonly resetsIn: number;
  public readonly module: string;
  public readonly moduleLabel: string;
  public readonly isTotal: boolean;
  public readonly scope: RateLimitScope;
  public readonly used: number | null;
  public readonly limit: number | null;

  constructor(
    module: string,
    resetsIn: number,
    isTotal = false,
    details?: { used?: number; limit?: number },
  ) {
    const resetWindow = formatResetWindow(resetsIn);
    const moduleLabel = getFeatureLabel(module);
    const msg = isTotal
      ? `You've covered a lot of ground today across multiple practice areas. Today's overall practice window will open again in about ${resetWindow}.`
      : `You've made strong progress in ${moduleLabel} today. That practice area will open again in about ${resetWindow}.`;
    super(msg);
    this.name = "RateLimitError";
    this.module = module;
    this.moduleLabel = moduleLabel;
    this.resetsIn = resetsIn;
    this.isTotal = isTotal;
    this.scope = isTotal ? "total" : "module";
    this.used = details?.used ?? null;
    this.limit = details?.limit ?? null;
  }
}

export class ConcurrencyLimitError extends Error {
  public readonly activeSessionType: string | null;
  public readonly activeSessionLabel: string | null;
  public readonly activeSessionId: string | null;
  public readonly activeSessionStartedAt: Date | null;
  public readonly activeSessionCount: number | null;
  public readonly limit: number | null;

  constructor(details?: ActiveSessionDetails) {
    const activeSessionLabel = details ? getFeatureLabel(details.featureKey) : null;
    const elapsed = details?.startedAt ? formatElapsedWindow(details.startedAt) : null;
    const message = details
      ? details.activeCount > 1
        ? `You're already making progress across ${details.activeCount} sessions. The most recent is ${activeSessionLabel}, started about ${elapsed} ago. Once one wraps up, you'll be ready to begin the next.`
        : `You're already making progress in ${activeSessionLabel}, started about ${elapsed} ago. Wrap that one up, and you'll be ready to begin the next.`
      : "You're already making progress in another session. Finish or end that one, and you'll be ready to start the next.";
    super(message);
    this.name = "ConcurrencyLimitError";
    this.activeSessionType = details?.featureKey ?? null;
    this.activeSessionLabel = activeSessionLabel;
    this.activeSessionId = details?.sessionId ?? null;
    this.activeSessionStartedAt = details?.startedAt ?? null;
    this.activeSessionCount = details?.activeCount ?? null;
    this.limit = details?.limit ?? null;
  }
}

export class ContractExpiredError extends Error {
  public readonly expiredDate: string;
  constructor(expiredDate: string) {
    super(
      "Practice access is paused for now because your organization's access window has ended. Your organization administrator can help restore it.",
    );
    this.name = "ContractExpiredError";
    this.expiredDate = expiredDate;
  }
}

export class MemberSuspendedError extends Error {
  constructor() {
    super(
      "Practice is paused for now. Your instructor can help you get back into sessions.",
    );
    this.name = "MemberSuspendedError";
  }
}

export function buildRateLimitErrorPayload(error: RateLimitError) {
  return {
    error: error.message,
    code: "RATE_LIMITED" as const,
    resetsIn: error.resetsIn,
    module: error.module,
    moduleLabel: error.moduleLabel,
    scope: error.scope,
    used: error.used,
    limit: error.limit,
  };
}

export function buildConcurrencyLimitErrorPayload(error: ConcurrencyLimitError) {
  return {
    error: error.message,
    code: "CONCURRENCY_LIMIT" as const,
    activeSessionType: error.activeSessionType,
    activeSessionLabel: error.activeSessionLabel,
    activeSessionId: error.activeSessionId,
    activeSessionStartedAt: error.activeSessionStartedAt?.toISOString() ?? null,
    activeSessionCount: error.activeSessionCount,
    limit: error.limit,
  };
}
