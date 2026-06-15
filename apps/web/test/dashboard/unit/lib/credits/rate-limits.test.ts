import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ConcurrencyLimitError,
  ContractExpiredError,
  MemberSuspendedError,
  RateLimitError,
} from "@/lib/credits/errors";
import {
  checkConcurrencyLimit,
  checkContractExpiry,
  checkDailyRateLimit,
  checkMemberSuspended,
  endOfDayInTimezone,
  msUntilMidnight,
  runSessionGates,
  startOfTodayInTimezone,
} from "@/lib/credits/rate-limits";

// ---------------------------------------------------------------------------
// Mock @/lib/prisma
// ---------------------------------------------------------------------------

vi.mock("@/lib/prisma", () => {
  const cVAnalysisSession = { count: vi.fn(), findFirst: vi.fn() };
  const speechCoachSession = { count: vi.fn(), findFirst: vi.fn() };
  const interviewSession = { count: vi.fn(), findFirst: vi.fn() };
  const simulationSession = { count: vi.fn(), findFirst: vi.fn() };
  const creditTransaction = { count: vi.fn() };
  const organization = { findUniqueOrThrow: vi.fn() };
  const organizationMember = { findFirstOrThrow: vi.fn() };

  const prisma = {
    cVAnalysisSession,
    speechCoachSession,
    interviewSession,
    simulationSession,
    creditTransaction,
    organization,
    organizationMember,
  };

  return { prisma };
});

// ---------------------------------------------------------------------------
// Helper: import the mocked prisma after vi.mock has been hoisted
// ---------------------------------------------------------------------------

async function getMockedPrisma() {
  const { prisma } = await import("@/lib/prisma");
  return prisma as unknown as {
    cVAnalysisSession: {
      count: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    speechCoachSession: {
      count: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    interviewSession: {
      count: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    simulationSession: {
      count: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    creditTransaction: { count: ReturnType<typeof vi.fn> };
    organization: { findUniqueOrThrow: ReturnType<typeof vi.fn> };
    organizationMember: { findFirstOrThrow: ReturnType<typeof vi.fn> };
  };
}

// ---------------------------------------------------------------------------
// Shared fixture factories
// ---------------------------------------------------------------------------

function makeOrg(overrides: Record<string, unknown> = {}) {
  return {
    billingModel: "POOLED",
    tokenEndDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
    timezone: "UTC",
    maxConcurrentSessions: 2,
    dailySessionLimits: { cv_analysis: 8, speech_session: 15, ai_interview: 8, work_simulation: 8, cv_builder_suggestion: 50, total: 30 } as Record<string, number>,
    ...overrides,
  };
}

function makeMember(overrides: Record<string, unknown> = {}) {
  return {
    id: "member-1",
    suspended: false,
    maxConcurrentSessionsOverride: null as number | null,
    dailySessionLimitsOverride: null as Record<string, number> | null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Part 1: Pure timezone helpers (use vi.setSystemTime)
// ---------------------------------------------------------------------------

describe("startOfTodayInTimezone", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // UTC: for a known UTC timestamp, returns UTC midnight of the same date
  it("UTC: returns UTC midnight for a mid-day UTC timestamp", () => {
    vi.setSystemTime(new Date("2026-03-19T14:30:00Z"));
    const result = startOfTodayInTimezone("UTC");
    expect(result.toISOString()).toBe("2026-03-19T00:00:00.000Z");
  });

  // America/New_York (UTC-5 in winter): 2026-01-15T03:00:00Z = 2026-01-14 22:00 EST
  // So "today" in NY is Jan 14, and midnight NY = 05:00 UTC
  it("America/New_York: returns NY midnight (UTC-5) for a UTC timestamp that is already next day in UTC", () => {
    vi.setSystemTime(new Date("2026-01-15T03:00:00Z"));
    const result = startOfTodayInTimezone("America/New_York");
    // 2026-01-14 00:00 EST = 2026-01-14T05:00:00Z
    expect(result.toISOString()).toBe("2026-01-14T05:00:00.000Z");
  });

  // Asia/Kolkata (UTC+5:30): 2026-03-19T00:30:00Z = 2026-03-19 06:00 IST
  // "today" in IST is Mar 19, and midnight IST = 2026-03-18T18:30:00Z
  it("Asia/Kolkata: returns IST midnight (UTC+5:30) for a timestamp in the same IST day", () => {
    vi.setSystemTime(new Date("2026-03-19T00:30:00Z"));
    const result = startOfTodayInTimezone("Asia/Kolkata");
    // 2026-03-19 00:00 IST = 2026-03-18T18:30:00Z
    expect(result.toISOString()).toBe("2026-03-18T18:30:00.000Z");
  });

  // Returns a Date object
  it("returns a Date object", () => {
    vi.setSystemTime(new Date("2026-03-19T14:30:00Z"));
    expect(startOfTodayInTimezone("UTC")).toBeInstanceOf(Date);
  });

  // The returned date is always in the past (or present) relative to now
  it("returned date is always <= now", () => {
    vi.setSystemTime(new Date("2026-03-19T14:30:00Z"));
    const result = startOfTodayInTimezone("UTC");
    expect(result.getTime()).toBeLessThanOrEqual(Date.now());
  });
});

describe("endOfDayInTimezone", () => {
  // UTC: returns 23:59:59.999Z for a given date
  it("UTC: returns 23:59:59.999Z for a mid-day UTC date", () => {
    const result = endOfDayInTimezone(new Date("2026-03-19T12:00:00Z"), "UTC");
    expect(result.toISOString()).toBe("2026-03-19T23:59:59.999Z");
  });

  // America/Chicago (UTC-6 in winter): for 2026-01-15, end of day = 23:59:59.999 CST = 2026-01-16T05:59:59.999Z
  it("America/Chicago: returns correct UTC instant for end of day in CST (UTC-6)", () => {
    const result = endOfDayInTimezone(new Date("2026-01-15T12:00:00Z"), "America/Chicago");
    // 2026-01-15 23:59:59.999 CST = 2026-01-16T05:59:59.999Z
    expect(result.toISOString()).toBe("2026-01-16T05:59:59.999Z");
  });

  // End-of-day is always after start-of-day
  it("end-of-day is after start-of-day for the same date in UTC", () => {
    beforeEach(() => { vi.useFakeTimers(); });
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-19T12:00:00Z"));
    const start = startOfTodayInTimezone("UTC");
    const end = endOfDayInTimezone(new Date("2026-03-19T12:00:00Z"), "UTC");
    expect(end.getTime()).toBeGreaterThan(start.getTime());
    vi.useRealTimers();
  });

  // Result milliseconds should be .999
  it("result timestamp has .999ms component", () => {
    const result = endOfDayInTimezone(new Date("2026-03-19T12:00:00Z"), "UTC");
    expect(result.getMilliseconds()).toBe(999);
  });
});

describe("msUntilMidnight", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // Returns a positive number
  it("returns a positive number", () => {
    vi.setSystemTime(new Date("2026-03-19T12:00:00Z"));
    expect(msUntilMidnight("UTC")).toBeGreaterThan(0);
  });

  // Returns a value <= 24 hours in ms
  it("returns a value <= 24 * 60 * 60 * 1000", () => {
    vi.setSystemTime(new Date("2026-03-19T12:00:00Z"));
    expect(msUntilMidnight("UTC")).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
  });

  // For a fixed "now" of 2026-03-19T23:00:00Z in UTC, returns ~1 hour
  it("returns approximately 1 hour when 1 hour remains until UTC midnight", () => {
    vi.setSystemTime(new Date("2026-03-19T23:00:00Z"));
    const result = msUntilMidnight("UTC");
    // Should be ~3600000ms (1 hour) with a 5 second tolerance
    expect(result).toBeGreaterThanOrEqual(3595000);
    expect(result).toBeLessThanOrEqual(3605000);
  });

  // Math.max(0, ...) ensures result is never negative
  it("is always >= 0 (Math.max(0, ...) guard)", () => {
    vi.setSystemTime(new Date("2026-03-19T06:00:00Z"));
    expect(msUntilMidnight("UTC")).toBeGreaterThanOrEqual(0);
  });
});

// ---------------------------------------------------------------------------
// Part 2: checkContractExpiry (synchronous, no Prisma)
// ---------------------------------------------------------------------------

describe("checkContractExpiry", () => {
  // INDIVIDUAL billing: never throws even with a past tokenEndDate
  it("INDIVIDUAL billing: does not throw even with past tokenEndDate", () => {
    expect(() =>
      checkContractExpiry({
        billingModel: "INDIVIDUAL",
        tokenEndDate: new Date("2020-01-01T00:00:00Z"),
        timezone: "UTC",
      }),
    ).not.toThrow();
  });

  // POOLED, null tokenEndDate: never throws (perpetual contract)
  it("POOLED, null tokenEndDate: does not throw (perpetual contract)", () => {
    expect(() =>
      checkContractExpiry({
        billingModel: "POOLED",
        tokenEndDate: null,
        timezone: "UTC",
      }),
    ).not.toThrow();
  });

  // POOLED, future tokenEndDate: does NOT throw
  it("POOLED, future tokenEndDate (tomorrow): does not throw", () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    expect(() =>
      checkContractExpiry({
        billingModel: "POOLED",
        tokenEndDate: tomorrow,
        timezone: "UTC",
      }),
    ).not.toThrow();
  });

  // POOLED, tokenEndDate = today in org's timezone: does NOT throw (end-of-day hasn't passed yet at start of day)
  it("POOLED, tokenEndDate = today in UTC: does not throw (end-of-day is 23:59:59.999 today)", () => {
    // Set "today" as 2026-03-19 UTC and test at noon — end of day hasn't passed
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-19T12:00:00Z"));
    expect(() =>
      checkContractExpiry({
        billingModel: "POOLED",
        tokenEndDate: new Date("2026-03-19T00:00:00Z"),
        timezone: "UTC",
      }),
    ).not.toThrow();
    vi.useRealTimers();
  });

  // POOLED, tokenEndDate = yesterday: throws ContractExpiredError
  it("POOLED, tokenEndDate = yesterday: throws ContractExpiredError", () => {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    expect(() =>
      checkContractExpiry({
        billingModel: "POOLED",
        tokenEndDate: yesterday,
        timezone: "UTC",
      }),
    ).toThrow(ContractExpiredError);
  });

  // ContractExpiredError.expiredDate matches the YYYY-MM-DD of tokenEndDate
  it("ContractExpiredError.expiredDate matches the YYYY-MM-DD of tokenEndDate", () => {
    const expiredDate = new Date("2026-01-31T12:00:00Z");
    let caught: unknown;
    try {
      checkContractExpiry({
        billingModel: "POOLED",
        tokenEndDate: expiredDate,
        timezone: "UTC",
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ContractExpiredError);
    expect((caught as ContractExpiredError).expiredDate).toBe("2026-01-31");
  });

  // POOLED billing, past date, America/New_York timezone
  it("POOLED, past tokenEndDate in America/New_York timezone: throws ContractExpiredError", () => {
    // A date clearly in the past
    const pastDate = new Date("2025-06-15T12:00:00Z");
    expect(() =>
      checkContractExpiry({
        billingModel: "POOLED",
        tokenEndDate: pastDate,
        timezone: "America/New_York",
      }),
    ).toThrow(ContractExpiredError);
  });

  // POOLED billing, future date, America/New_York timezone
  it("POOLED, future tokenEndDate in America/New_York timezone: does not throw", () => {
    const futureDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    expect(() =>
      checkContractExpiry({
        billingModel: "POOLED",
        tokenEndDate: futureDate,
        timezone: "America/New_York",
      }),
    ).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Part 3: checkMemberSuspended (synchronous, no Prisma)
// ---------------------------------------------------------------------------

describe("checkMemberSuspended", () => {
  // suspended: true → throws MemberSuspendedError
  it("suspended: true → throws MemberSuspendedError", () => {
    expect(() => checkMemberSuspended({ suspended: true })).toThrow(MemberSuspendedError);
  });

  // suspended: false → does NOT throw
  it("suspended: false → does not throw", () => {
    expect(() => checkMemberSuspended({ suspended: false })).not.toThrow();
  });

  // Extra properties on the member object do not affect behavior
  it("does not throw for a non-suspended member with extra properties", () => {
    expect(() =>
      checkMemberSuspended({ suspended: false } as { suspended: boolean }),
    ).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Part 4: checkConcurrencyLimit (async, mock Prisma)
// ---------------------------------------------------------------------------

describe("checkConcurrencyLimit", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
    prisma.cVAnalysisSession.findFirst.mockResolvedValue(null);
    prisma.speechCoachSession.findFirst.mockResolvedValue(null);
    prisma.interviewSession.findFirst.mockResolvedValue(null);
    prisma.simulationSession.findFirst.mockResolvedValue(null);
  });

  function setupCounts({
    cv = 0,
    speech = 0,
    interview = 0,
    simulation = 0,
  } = {}) {
    prisma.cVAnalysisSession.count.mockResolvedValue(cv);
    prisma.speechCoachSession.count.mockResolvedValue(speech);
    prisma.interviewSession.count.mockResolvedValue(interview);
    prisma.simulationSession.count.mockResolvedValue(simulation);
  }

  function setupLatestSessions({
    cv = null,
    speech = null,
    interview = null,
    simulation = null,
  }: {
    cv?: { id: string; createdAt: Date } | null;
    speech?: { id: string; createdAt: Date } | null;
    interview?: { id: string; createdAt: Date } | null;
    simulation?: { id: string; createdAt: Date } | null;
  } = {}) {
    prisma.cVAnalysisSession.findFirst.mockResolvedValue(cv);
    prisma.speechCoachSession.findFirst.mockResolvedValue(speech);
    prisma.interviewSession.findFirst.mockResolvedValue(interview);
    prisma.simulationSession.findFirst.mockResolvedValue(simulation);
  }

  // limit=1, all counts=0: does NOT throw
  it("limit=1, all counts=0: does not throw", async () => {
    setupCounts();
    await expect(
      checkConcurrencyLimit("user-1", { maxConcurrentSessions: 1 }, { maxConcurrentSessionsOverride: null }),
    ).resolves.toBeUndefined();
  });

  // limit=1, speechCount=1: throws ConcurrencyLimitError (1 >= 1)
  it("limit=1, speechCount=1: throws ConcurrencyLimitError", async () => {
    setupCounts({ speech: 1 });
    await expect(
      checkConcurrencyLimit("user-1", { maxConcurrentSessions: 1 }, { maxConcurrentSessionsOverride: null }),
    ).rejects.toThrow(ConcurrencyLimitError);
  });

  // limit=2, speech=1, rest=0: does NOT throw (1 < 2)
  it("limit=2, speech=1, interview=0, simulation=0: does not throw", async () => {
    setupCounts({ speech: 1 });
    await expect(
      checkConcurrencyLimit("user-1", { maxConcurrentSessions: 2 }, { maxConcurrentSessionsOverride: null }),
    ).resolves.toBeUndefined();
  });

  // limit=2, speech=1, interview=1: throws ConcurrencyLimitError (2 >= 2)
  it("limit=2, speech=1, interview=1: throws ConcurrencyLimitError (total=2 >= limit=2)", async () => {
    setupCounts({ speech: 1, interview: 1 });
    await expect(
      checkConcurrencyLimit("user-1", { maxConcurrentSessions: 2 }, { maxConcurrentSessionsOverride: null }),
    ).rejects.toThrow(ConcurrencyLimitError);
  });

  it("surfaces the most recent active session in the concurrency error", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-22T17:00:00Z"));
    setupCounts({ speech: 1, interview: 1 });
    setupLatestSessions({
      speech: { id: "speech-123", createdAt: new Date("2026-03-22T16:15:00Z") },
      interview: { id: "interview-456", createdAt: new Date("2026-03-22T16:30:00Z") },
    });

    let caught: unknown;
    try {
      await checkConcurrencyLimit(
        "user-1",
        { maxConcurrentSessions: 2 },
        { maxConcurrentSessionsOverride: null },
      );
    } catch (error) {
      caught = error;
    } finally {
      vi.useRealTimers();
    }

    expect(caught).toBeInstanceOf(ConcurrencyLimitError);
    expect((caught as ConcurrencyLimitError).activeSessionType).toBe("ai_interview");
    expect((caught as ConcurrencyLimitError).activeSessionId).toBe("interview-456");
    expect((caught as ConcurrencyLimitError).activeSessionCount).toBe(2);
    expect((caught as ConcurrencyLimitError).message).toContain("AI Interview");
    expect((caught as ConcurrencyLimitError).message).toContain("30 minutes ago");
  });

  // limit=0 (unlimited): does NOT throw even with speechCount=100
  it("limit=0 (unlimited): does not throw even with speechCount=100", async () => {
    // limit=0 → no Prisma queries should even be made
    setupCounts({ speech: 100 });
    await expect(
      checkConcurrencyLimit("user-1", { maxConcurrentSessions: 0 }, { maxConcurrentSessionsOverride: null }),
    ).resolves.toBeUndefined();
    // When limit <= 0 we skip Prisma entirely
    expect(prisma.speechCoachSession.count).not.toHaveBeenCalled();
  });

  // memberOverride=0 (unlimited): does NOT throw even with interviewCount=100
  it("memberOverride=0 (unlimited): does not throw even with interviewCount=100", async () => {
    setupCounts({ interview: 100 });
    await expect(
      checkConcurrencyLimit("user-1", { maxConcurrentSessions: 2 }, { maxConcurrentSessionsOverride: 0 }),
    ).resolves.toBeUndefined();
    expect(prisma.interviewSession.count).not.toHaveBeenCalled();
  });

  // memberOverride=3 overrides org limit of 1: with 2 active sessions, does NOT throw
  it("memberOverride=3 overrides org limit of 1: does not throw with 2 active sessions", async () => {
    setupCounts({ speech: 1, interview: 1 });
    await expect(
      checkConcurrencyLimit("user-1", { maxConcurrentSessions: 1 }, { maxConcurrentSessionsOverride: 3 }),
    ).resolves.toBeUndefined();
  });

  it("cvAnalysisSession query counts pending + processing rows", async () => {
    setupCounts();
    await checkConcurrencyLimit("user-1", { maxConcurrentSessions: 5 }, { maxConcurrentSessionsOverride: null });
    const callArg = prisma.cVAnalysisSession.count.mock.calls[0][0];
    expect(callArg).toMatchObject({
      where: {
        status: { in: ["pending", "processing"] },
        createdAt: { gte: expect.any(Date) },
      },
    });
  });

  // speechCoachSession query uses { started: true, endedAt: null }
  it("speechCoachSession query only counts started sessions without an end time", async () => {
    setupCounts();
    await checkConcurrencyLimit("user-1", { maxConcurrentSessions: 5 }, { maxConcurrentSessionsOverride: null });
    const callArg = prisma.speechCoachSession.count.mock.calls[0][0];
    expect(callArg).toMatchObject({
      where: {
        started: true,
        endedAt: null,
        createdAt: { gte: expect.any(Date) },
      },
    });
  });

  // interviewSession query covers live active runs (24h) AND fresh
  // never-connected `created` rows (30 min idle window). Final-state rows
  // (`endedAt: { not: null }`) are excluded.
  it("interviewSession query counts active + recent created rows", async () => {
    setupCounts();
    await checkConcurrencyLimit("user-1", { maxConcurrentSessions: 5 }, { maxConcurrentSessionsOverride: null });
    const callArg = prisma.interviewSession.count.mock.calls[0][0];
    expect(callArg).toMatchObject({
      where: {
        endedAt: null,
        OR: [
          { status: "active", createdAt: { gte: expect.any(Date) } },
          { status: "created", createdAt: { gte: expect.any(Date) } },
        ],
      },
    });
  });

  // simulationSession query covers idle + running generation phases AND
  // sessions that have no generationJob yet (just-created shells).
  it("simulationSession query counts pre-terminal generation phases", async () => {
    setupCounts();
    await checkConcurrencyLimit("user-1", { maxConcurrentSessions: 5 }, { maxConcurrentSessionsOverride: null });
    const callArg = prisma.simulationSession.count.mock.calls[0][0];
    expect(callArg).toMatchObject({
      where: {
        OR: [
          {
            createdAt: { gte: expect.any(Date) },
            generationJob: { is: { status: { in: ["idle", "running"] } } },
          },
          {
            createdAt: { gte: expect.any(Date) },
            generationJob: { is: null },
          },
        ],
      },
    });
  });

});

// ---------------------------------------------------------------------------
// Part 5: checkDailyRateLimit (async, mock Prisma)
// ---------------------------------------------------------------------------

describe("checkDailyRateLimit", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
    // Default: all counts return 0
    prisma.cVAnalysisSession.count.mockResolvedValue(0);
    prisma.cVAnalysisSession.findFirst.mockResolvedValue(null);
    prisma.speechCoachSession.count.mockResolvedValue(0);
    prisma.speechCoachSession.findFirst.mockResolvedValue(null);
    prisma.interviewSession.count.mockResolvedValue(0);
    prisma.interviewSession.findFirst.mockResolvedValue(null);
    prisma.simulationSession.count.mockResolvedValue(0);
    prisma.simulationSession.findFirst.mockResolvedValue(null);
    prisma.creditTransaction.count.mockResolvedValue(0);
  });

  const baseOrg = { dailySessionLimits: { cv_analysis: 8, speech_session: 15, ai_interview: 8, work_simulation: 8, cv_builder_suggestion: 50, total: 30 } as Record<string, number>, timezone: "UTC" };
  const baseMember = { dailySessionLimitsOverride: null as Record<string, number> | null };

  it("cv_analysis: uses cVAnalysisSession table count", async () => {
    prisma.cVAnalysisSession.count.mockResolvedValue(3);
    await checkDailyRateLimit("user-1", "member-1", "cv_analysis", baseOrg, baseMember);
    expect(prisma.cVAnalysisSession.count).toHaveBeenCalled();
  });

  // speech_session: moduleCount < limit → does NOT throw
  it("speech_session: moduleCount < limit → does not throw", async () => {
    prisma.speechCoachSession.count.mockResolvedValue(5); // 5 < 15
    await expect(
      checkDailyRateLimit("user-1", "member-1", "speech_session", baseOrg, baseMember),
    ).resolves.toBeUndefined();
  });

  // speech_session: moduleCount == limit → throws RateLimitError with isTotal=false
  it("speech_session: moduleCount == limit → throws RateLimitError with isTotal=false", async () => {
    prisma.speechCoachSession.count.mockResolvedValue(15); // 15 >= 15
    let caught: unknown;
    try {
      await checkDailyRateLimit("user-1", "member-1", "speech_session", baseOrg, baseMember);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(RateLimitError);
    expect((caught as RateLimitError).isTotal).toBe(false);
    expect((caught as RateLimitError).module).toBe("speech_session");
    expect((caught as RateLimitError).scope).toBe("module");
    expect((caught as RateLimitError).moduleLabel).toBe("Speech Coach");
    expect((caught as RateLimitError).used).toBe(15);
    expect((caught as RateLimitError).limit).toBe(15);
    expect((caught as RateLimitError).message).toContain(
      "You've made strong progress in Speech Coach today.",
    );
  });

  // ai_interview: uses interviewSession table count (not creditTransaction)
  it("ai_interview: uses interviewSession table count", async () => {
    prisma.interviewSession.count.mockResolvedValue(3);
    await checkDailyRateLimit("user-1", "member-1", "ai_interview", baseOrg, baseMember);
    expect(prisma.interviewSession.count).toHaveBeenCalled();
    expect(prisma.creditTransaction.count).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ feature: "ai_interview" }) }),
    );
  });

  // work_simulation: uses simulationSession table count
  it("work_simulation: uses simulationSession table count", async () => {
    prisma.simulationSession.count.mockResolvedValue(2);
    await checkDailyRateLimit("user-1", "member-1", "work_simulation", baseOrg, baseMember);
    expect(prisma.simulationSession.count).toHaveBeenCalled();
  });

  // cv_builder_suggestion: uses creditTransaction.count with DEBIT type
  it("cv_builder_suggestion: uses creditTransaction.count with memberId, feature, and DEBIT type", async () => {
    prisma.creditTransaction.count.mockResolvedValue(10);
    await checkDailyRateLimit("user-1", "member-1", "cv_builder_suggestion", baseOrg, baseMember);
    expect(prisma.creditTransaction.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          memberId: "member-1",
          feature: "cv_builder_suggestion",
          type: "DEBIT",
        }),
      }),
    );
  });

  // unknown feature key: returns without throwing
  it("unknown feature key: returns without throwing (skip)", async () => {
    await expect(
      checkDailyRateLimit("user-1", "member-1", "nonexistent_feature", baseOrg, baseMember),
    ).resolves.toBeUndefined();
  });

  // effectiveLimit=0: returns without throwing (unlimited)
  it("effectiveLimit=0: returns without throwing (unlimited)", async () => {
    const orgWithZeroLimit = {
      dailySessionLimits: { speech_session: 0, total: 0 } as Record<string, number>,
      timezone: "UTC",
    };
    await expect(
      checkDailyRateLimit("user-1", "member-1", "speech_session", orgWithZeroLimit, baseMember),
    ).resolves.toBeUndefined();
    // No Prisma queries should be made for zero limit
    expect(prisma.speechCoachSession.count).not.toHaveBeenCalled();
  });

  // member override for speech_session overrides org limit
  it("member dailySessionLimitsOverride overrides org limit for speech_session", async () => {
    prisma.speechCoachSession.count.mockResolvedValue(3); // 3 >= member override of 3
    const memberWithOverride = {
      dailySessionLimitsOverride: { speech_session: 3, total: 100 } as Record<string, number>,
    };
    let caught: unknown;
    try {
      await checkDailyRateLimit("user-1", "member-1", "speech_session", baseOrg, memberWithOverride);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(RateLimitError);
    // 3 >= 3 (member override), NOT the org default of 15
    expect((caught as RateLimitError).isTotal).toBe(false);
    expect((caught as RateLimitError).used).toBe(3);
    expect((caught as RateLimitError).limit).toBe(3);
  });

  // Cross-module total: individual under limit but total hits "total" limit → throws RateLimitError with isTotal=true
  it("cross-module total: individual under limit but total exceeds 'total' limit → throws RateLimitError with isTotal=true", async () => {
    // speech_session limit = 15, speech count = 10 (under per-module limit)
    // total limit = 30, but total across all = 31
    prisma.speechCoachSession.count.mockResolvedValue(10); // per-module: 10 < 15, but also counted in total
    prisma.interviewSession.count.mockResolvedValue(10);
    prisma.simulationSession.count.mockResolvedValue(10);
    prisma.creditTransaction.count.mockResolvedValue(1); // cv_builder_suggestion total

    let caught: unknown;
    try {
      await checkDailyRateLimit("user-1", "member-1", "speech_session", baseOrg, baseMember);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(RateLimitError);
    expect((caught as RateLimitError).isTotal).toBe(true);
    expect((caught as RateLimitError).module).toBe("total");
    expect((caught as RateLimitError).scope).toBe("total");
    expect((caught as RateLimitError).moduleLabel).toBe("overall practice");
    expect((caught as RateLimitError).used).toBe(31);
    expect((caught as RateLimitError).limit).toBe(30);
    expect((caught as RateLimitError).message).toContain(
      "You've covered a lot of ground today across multiple practice areas.",
    );
    expect((caught as RateLimitError).message).toContain(
      "Today's overall practice window will open again in about",
    );
  });

  // RateLimitError.resetsIn is > 0
  it("RateLimitError.resetsIn is > 0", async () => {
    prisma.speechCoachSession.count.mockResolvedValue(15); // hit limit
    let caught: unknown;
    try {
      await checkDailyRateLimit("user-1", "member-1", "speech_session", baseOrg, baseMember);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(RateLimitError);
    expect((caught as RateLimitError).resetsIn).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Part 6: runSessionGates (async, mock Prisma)
// ---------------------------------------------------------------------------

describe("runSessionGates", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();

    // Default happy-path mock responses
    prisma.organization.findUniqueOrThrow.mockResolvedValue({
      billingModel: "POOLED",
      tokenEndDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      timezone: "UTC",
      maxConcurrentSessions: 5,
      dailySessionLimits: { speech_session: 15, ai_interview: 8, work_simulation: 8, cv_builder_suggestion: 50, total: 30 },
    });
    prisma.organizationMember.findFirstOrThrow.mockResolvedValue({
      id: "member-1",
      suspended: false,
      maxConcurrentSessionsOverride: null,
      dailySessionLimitsOverride: null,
    });
    // All session counts = 0 (well under limits)
    prisma.cVAnalysisSession.count.mockResolvedValue(0);
    prisma.speechCoachSession.count.mockResolvedValue(0);
    prisma.interviewSession.count.mockResolvedValue(0);
    prisma.simulationSession.count.mockResolvedValue(0);
    prisma.creditTransaction.count.mockResolvedValue(0);
  });

  // Happy path: POOLED, active contract, not suspended, under all limits → resolves
  it("happy path: POOLED active org, active member, under limits → resolves without throwing", async () => {
    await expect(
      runSessionGates({ userId: "user-1", organizationId: "org-1", featureKey: "speech_session" }),
    ).resolves.toBeUndefined();
  });

  // INDIVIDUAL billing: checkContractExpiry skips, gate passes
  it("INDIVIDUAL billing: contract expiry check is skipped, gate passes", async () => {
    // tokenEndDate in the past — would throw ContractExpiredError for POOLED, but not INDIVIDUAL
    prisma.organization.findUniqueOrThrow.mockResolvedValue({
      billingModel: "INDIVIDUAL",
      tokenEndDate: new Date("2020-01-01T00:00:00Z"), // clearly expired date
      timezone: "UTC",
      maxConcurrentSessions: 5,
      dailySessionLimits: { speech_session: 15, total: 30 },
    });
    await expect(
      runSessionGates({ userId: "user-1", organizationId: "org-1", featureKey: "speech_session" }),
    ).resolves.toBeUndefined();
  });

  // Gate order 1: expired contract → throws ContractExpiredError even if member is suspended
  it("gate order 1: expired contract throws ContractExpiredError before checking suspension", async () => {
    prisma.organization.findUniqueOrThrow.mockResolvedValue({
      billingModel: "POOLED",
      tokenEndDate: new Date("2020-01-01T00:00:00Z"), // expired
      timezone: "UTC",
      maxConcurrentSessions: 5,
      dailySessionLimits: { speech_session: 15, total: 30 },
    });
    // Member is ALSO suspended — but contract expiry should throw first
    prisma.organizationMember.findFirstOrThrow.mockResolvedValue({
      id: "member-1",
      suspended: true,
      maxConcurrentSessionsOverride: null,
      dailySessionLimitsOverride: null,
    });
    await expect(
      runSessionGates({ userId: "user-1", organizationId: "org-1", featureKey: "speech_session" }),
    ).rejects.toThrow(ContractExpiredError);
  });

  // Gate order 2: active contract, suspended member → throws MemberSuspendedError
  it("gate order 2: active contract + suspended member → throws MemberSuspendedError", async () => {
    prisma.organizationMember.findFirstOrThrow.mockResolvedValue({
      id: "member-1",
      suspended: true,
      maxConcurrentSessionsOverride: null,
      dailySessionLimitsOverride: null,
    });
    await expect(
      runSessionGates({ userId: "user-1", organizationId: "org-1", featureKey: "speech_session" }),
    ).rejects.toThrow(MemberSuspendedError);
  });

  // Gate order 3: active contract, not suspended, concurrency exceeded → throws ConcurrencyLimitError
  it("gate order 3: not suspended + concurrency exceeded → throws ConcurrencyLimitError", async () => {
    prisma.organization.findUniqueOrThrow.mockResolvedValue({
      billingModel: "POOLED",
      tokenEndDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      timezone: "UTC",
      maxConcurrentSessions: 1, // limit of 1
      dailySessionLimits: { speech_session: 15, total: 30 },
    });
    // 1 active speech session → concurrency hit
    prisma.speechCoachSession.count.mockResolvedValue(1);
    await expect(
      runSessionGates({ userId: "user-1", organizationId: "org-1", featureKey: "speech_session" }),
    ).rejects.toThrow(ConcurrencyLimitError);
  });

  // Gate order 4: active contract, not suspended, concurrency ok, rate limit exceeded → throws RateLimitError
  it("gate order 4: concurrency ok + rate limit exceeded → throws RateLimitError", async () => {
    prisma.organization.findUniqueOrThrow.mockResolvedValue({
      billingModel: "POOLED",
      tokenEndDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      timezone: "UTC",
      // maxConcurrentSessions=10 so that 5 active sessions (5 < 10) passes the concurrency gate
      // before the rate limit gate fires at speech_session daily limit=5
      maxConcurrentSessions: 10,
      dailySessionLimits: { speech_session: 5, total: 30 },
    });
    // 5 speech sessions today → passes concurrency (5 < 10) but hits daily rate limit (5 >= 5)
    prisma.speechCoachSession.count.mockResolvedValue(5);
    await expect(
      runSessionGates({ userId: "user-1", organizationId: "org-1", featureKey: "speech_session" }),
    ).rejects.toThrow(RateLimitError);
  });
});

// ---------------------------------------------------------------------------
// checkDailyRateLimit — uncovered branches
// ---------------------------------------------------------------------------

describe("checkDailyRateLimit — uncovered branches", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
    // reset all counts to 0
    prisma.speechCoachSession.count.mockResolvedValue(0);
    prisma.interviewSession.count.mockResolvedValue(0);
    prisma.simulationSession.count.mockResolvedValue(0);
    prisma.creditTransaction.count.mockResolvedValue(0);
  });

  it("unknown feature key: skips rate limiting entirely (no error thrown)", async () => {
    await expect(
      checkDailyRateLimit(
        "user-1",
        "member-1",
        "some_unknown_feature_xyz", // not in SESSION_TABLE_MAP or TRANSACTION_RATE_LIMIT_FEATURES
        { dailySessionLimits: { some_unknown_feature_xyz: 5 } as Record<string, number>, timezone: "UTC" },
        { dailySessionLimitsOverride: null },
      ),
    ).resolves.toBeUndefined();

    // No count queries should be made — the function hits the else { return; } branch
    expect(prisma.speechCoachSession.count).not.toHaveBeenCalled();
    expect(prisma.interviewSession.count).not.toHaveBeenCalled();
    expect(prisma.simulationSession.count).not.toHaveBeenCalled();
    expect(prisma.creditTransaction.count).not.toHaveBeenCalled();
  });

  it("falls back to DEFAULT_DAILY_SESSION_LIMITS when org has no dailySessionLimits (null) and no member override", async () => {
    // speech_session default limit is > 0; count = 0 → should resolve fine
    await expect(
      checkDailyRateLimit(
        "user-1",
        "member-1",
        "speech_session",
        { dailySessionLimits: null as unknown as Record<string, number>, timezone: "UTC" }, // null → falls back to DEFAULT
        { dailySessionLimitsOverride: null },
      ),
    ).resolves.toBeUndefined();

    // Verify speechCoachSession.count was called (the function ran normally, did not bail early)
    expect(prisma.speechCoachSession.count).toHaveBeenCalled();
  });

  it("uses DEFAULT total limit when org dailySessionLimits is null (total check does not throw when counts are 0)", async () => {
    // All session counts are 0 → total is 0, well below any DEFAULT total limit → resolves
    prisma.speechCoachSession.count.mockResolvedValue(0);
    prisma.interviewSession.count.mockResolvedValue(0);
    prisma.simulationSession.count.mockResolvedValue(0);
    prisma.creditTransaction.count.mockResolvedValue(0);

    await expect(
      checkDailyRateLimit(
        "user-1",
        "member-1",
        "speech_session",
        { dailySessionLimits: null as unknown as Record<string, number>, timezone: "UTC" },
        { dailySessionLimitsOverride: null },
      ),
    ).resolves.toBeUndefined();
  });

  // Line 226-229: memberLimits?.["total"] branch — member has a "total" key in their override
  it("uses member dailySessionLimitsOverride['total'] as totalLimit when member sets it (line 226-227)", async () => {
    // Per-module: speech count = 2 < 15 (org speech limit) → per-module passes
    // Total: member override = 5; speech(2) + interview(3) = 5 >= 5 → throws isTotal=true
    prisma.speechCoachSession.count.mockResolvedValue(2);
    prisma.interviewSession.count.mockResolvedValue(3);
    prisma.simulationSession.count.mockResolvedValue(0);
    prisma.creditTransaction.count.mockResolvedValue(0);

    const memberWithTotalOverride = {
      // Only "total" key — no per-module override, so org default (15) is used for speech check
      dailySessionLimitsOverride: { total: 5 } as Record<string, number>,
    };

    let caught: unknown;
    try {
      await checkDailyRateLimit(
        "user-1",
        "member-1",
        "speech_session",
        { dailySessionLimits: { speech_session: 15, total: 30 } as Record<string, number>, timezone: "UTC" },
        memberWithTotalOverride,
      );
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(RateLimitError);
    // totalLimit came from member override (5), not org (30) → isTotal=true
    expect((caught as RateLimitError).isTotal).toBe(true);
    expect((caught as RateLimitError).module).toBe("total");
  });

  // Line 231: !totalLimit early return — when totalLimit === 0, skip cross-module queries entirely
  it("skips cross-module total queries when totalLimit is 0 (line 231 early-return branch)", async () => {
    // speech_session per-module: count=0 < 15 → passes
    // total limit = 0 → hits `if (!totalLimit || totalLimit <= 0) return;` → returns early
    prisma.speechCoachSession.count.mockResolvedValue(0);

    await expect(
      checkDailyRateLimit(
        "user-1",
        "member-1",
        "speech_session",
        { dailySessionLimits: { speech_session: 15, total: 0 } as Record<string, number>, timezone: "UTC" },
        { dailySessionLimitsOverride: null },
      ),
    ).resolves.toBeUndefined();

    // speechCoachSession.count called exactly once (per-module only — total query skipped)
    expect(prisma.speechCoachSession.count).toHaveBeenCalledTimes(1);
    // These would only be called by the cross-module total check, which was skipped
    expect(prisma.interviewSession.count).not.toHaveBeenCalled();
    expect(prisma.simulationSession.count).not.toHaveBeenCalled();
  });
});
