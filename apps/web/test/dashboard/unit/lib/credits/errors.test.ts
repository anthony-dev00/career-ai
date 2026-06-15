import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildConcurrencyLimitErrorPayload,
  buildRateLimitErrorPayload,
  ConcurrencyLimitError,
  ContractExpiredError,
  MemberSuspendedError,
  PoolExhaustedError,
  RateLimitError,
  UserCapReachedError,
} from "@/lib/credits/errors";

// ---------------------------------------------------------------------------
// PoolExhaustedError
// ---------------------------------------------------------------------------

describe("PoolExhaustedError", () => {
  it("is an instance of Error", () => {
    expect(new PoolExhaustedError()).toBeInstanceOf(Error);
  });

  it("has the correct name", () => {
    expect(new PoolExhaustedError().name).toBe("PoolExhaustedError");
  });

  it("has the exact error message", () => {
    expect(new PoolExhaustedError().message).toBe(
      "Your organization's credit pool is exhausted. Contact your admin.",
    );
  });
});

// ---------------------------------------------------------------------------
// UserCapReachedError
// ---------------------------------------------------------------------------

describe("UserCapReachedError", () => {
  it("is an instance of Error", () => {
    expect(new UserCapReachedError()).toBeInstanceOf(Error);
  });

  it("has the correct name", () => {
    expect(new UserCapReachedError().name).toBe("UserCapReachedError");
  });

  it("has the exact error message", () => {
    expect(new UserCapReachedError().message).toBe(
      "You've reached your monthly usage limit. Contact your admin to adjust your limit or wait for the next period.",
    );
  });

  it("stores resetsAt as null by default", () => {
    expect(new UserCapReachedError().resetsAt).toBeNull();
  });

  it("stores resetsAt when provided", () => {
    const date = new Date("2026-04-01T00:00:00Z");
    expect(new UserCapReachedError(date).resetsAt).toBe(date);
  });
});

// ---------------------------------------------------------------------------
// RateLimitError
// ---------------------------------------------------------------------------

describe("RateLimitError", () => {
  it("is an instance of Error", () => {
    expect(new RateLimitError("speech_session", 3600000)).toBeInstanceOf(Error);
  });

  it("has the correct name", () => {
    expect(new RateLimitError("speech_session", 3600000).name).toBe("RateLimitError");
  });

  it("isTotal=false: uses the module-specific message", () => {
    const err = new RateLimitError("speech_session", 3600000, false);
    expect(err.message).toBe(
      "You've made strong progress in Speech Coach today. That practice area will open again in about 1 hour.",
    );
  });

  it("isTotal=false: isTotal property is false", () => {
    const err = new RateLimitError("speech_session", 3600000, false);
    expect(err.isTotal).toBe(false);
  });

  it("isTotal=true: uses the total message", () => {
    const err = new RateLimitError("total", 3600000, true);
    expect(err.message).toBe(
      "You've covered a lot of ground today across multiple practice areas. Today's overall practice window will open again in about 1 hour.",
    );
  });

  it("isTotal=true: isTotal property is true", () => {
    const err = new RateLimitError("total", 3600000, true);
    expect(err.isTotal).toBe(true);
  });

  it("stores the module name", () => {
    const err = new RateLimitError("ai_interview", 7200000);
    expect(err.module).toBe("ai_interview");
  });

  it("stores scope, label, and usage details", () => {
    const err = new RateLimitError("ai_interview", 7200000, false, {
      used: 8,
      limit: 8,
    });
    expect(err.scope).toBe("module");
    expect(err.moduleLabel).toBe("AI Interview");
    expect(err.used).toBe(8);
    expect(err.limit).toBe(8);
  });

  it("stores resetsIn in ms", () => {
    const err = new RateLimitError("work_simulation", 86400000);
    expect(err.resetsIn).toBe(86400000);
  });

  it("formats sub-hour windows in minutes", () => {
    const err = new RateLimitError("speech_session", 25 * 60 * 1000, false);
    expect(err.message).toContain("about 25 minutes");
  });

  it("rounds partial hours up to the next hour", () => {
    const err = new RateLimitError("speech_session", 61 * 60 * 1000, false);
    expect(err.message).toContain("about 2 hours");
  });

  it("defaults isTotal to false when not provided", () => {
    const err = new RateLimitError("cv_builder_suggestion", 3600000);
    expect(err.isTotal).toBe(false);
  });

  it("does NOT contain the word 'credit' in its message (invisible governance)", () => {
    const moduleErr = new RateLimitError("speech_session", 3600000, false);
    const totalErr = new RateLimitError("total", 3600000, true);
    expect(moduleErr.message.toLowerCase()).not.toContain("credit");
    expect(totalErr.message.toLowerCase()).not.toContain("credit");
  });

  it("builds an API payload with scope and usage details", () => {
    const payload = buildRateLimitErrorPayload(
      new RateLimitError("speech_session", 3600000, false, {
        used: 15,
        limit: 15,
      }),
    );
    expect(payload).toEqual({
      error:
        "You've made strong progress in Speech Coach today. That practice area will open again in about 1 hour.",
      code: "RATE_LIMITED",
      resetsIn: 3600000,
      module: "speech_session",
      moduleLabel: "Speech Coach",
      scope: "module",
      used: 15,
      limit: 15,
    });
  });
});

// ---------------------------------------------------------------------------
// ConcurrencyLimitError
// ---------------------------------------------------------------------------

describe("ConcurrencyLimitError", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-22T17:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is an instance of Error", () => {
    expect(new ConcurrencyLimitError()).toBeInstanceOf(Error);
  });

  it("has the correct name", () => {
    expect(new ConcurrencyLimitError().name).toBe("ConcurrencyLimitError");
  });

  it("has the exact error message", () => {
    expect(new ConcurrencyLimitError().message).toBe(
      "You're already making progress in another session. Finish or end that one, and you'll be ready to start the next.",
    );
  });

  it("does NOT contain the word 'credit' in its message (invisible governance)", () => {
    expect(new ConcurrencyLimitError().message.toLowerCase()).not.toContain("credit");
  });

  it("includes active session details when available", () => {
    const err = new ConcurrencyLimitError({
      featureKey: "ai_interview",
      sessionId: "int-123",
      startedAt: new Date("2026-03-22T16:30:00Z"),
      activeCount: 2,
      limit: 1,
    });
    expect(err.message).toBe(
      "You're already making progress across 2 sessions. The most recent is AI Interview, started about 30 minutes ago. Once one wraps up, you'll be ready to begin the next.",
    );
    expect(err.activeSessionType).toBe("ai_interview");
    expect(err.activeSessionLabel).toBe("AI Interview");
    expect(err.activeSessionId).toBe("int-123");
    expect(err.activeSessionStartedAt?.toISOString()).toBe("2026-03-22T16:30:00.000Z");
    expect(err.activeSessionCount).toBe(2);
    expect(err.limit).toBe(1);
  });

  it("builds an API payload with active session metadata", () => {
    const payload = buildConcurrencyLimitErrorPayload(
      new ConcurrencyLimitError({
        featureKey: "speech_session",
        sessionId: "speech-123",
        startedAt: new Date("2026-03-22T16:45:00Z"),
        activeCount: 1,
        limit: 1,
      }),
    );
    expect(payload).toEqual({
      error:
        "You're already making progress in Speech Coach, started about 15 minutes ago. Wrap that one up, and you'll be ready to begin the next.",
      code: "CONCURRENCY_LIMIT",
      activeSessionType: "speech_session",
      activeSessionLabel: "Speech Coach",
      activeSessionId: "speech-123",
      activeSessionStartedAt: "2026-03-22T16:45:00.000Z",
      activeSessionCount: 1,
      limit: 1,
    });
  });
});

// ---------------------------------------------------------------------------
// ContractExpiredError
// ---------------------------------------------------------------------------

describe("ContractExpiredError", () => {
  it("is an instance of Error", () => {
    expect(new ContractExpiredError("2026-01-31")).toBeInstanceOf(Error);
  });

  it("has the correct name", () => {
    expect(new ContractExpiredError("2026-01-31").name).toBe("ContractExpiredError");
  });

  it("has the exact error message", () => {
    expect(new ContractExpiredError("2026-01-31").message).toBe(
      "Practice access is paused for now because your organization's access window has ended. Your organization administrator can help restore it.",
    );
  });

  it("stores the expiredDate string", () => {
    const err = new ContractExpiredError("2025-12-31");
    expect(err.expiredDate).toBe("2025-12-31");
  });

  it("does NOT contain the word 'credit' in its message (invisible governance)", () => {
    expect(new ContractExpiredError("2026-01-31").message.toLowerCase()).not.toContain("credit");
  });
});

// ---------------------------------------------------------------------------
// MemberSuspendedError
// ---------------------------------------------------------------------------

describe("MemberSuspendedError", () => {
  it("is an instance of Error", () => {
    expect(new MemberSuspendedError()).toBeInstanceOf(Error);
  });

  it("has the correct name", () => {
    expect(new MemberSuspendedError().name).toBe("MemberSuspendedError");
  });

  it("has the exact error message", () => {
    expect(new MemberSuspendedError().message).toBe(
      "Practice is paused for now. Your instructor can help you get back into sessions.",
    );
  });

  it("does NOT contain the word 'credit' in its message (invisible governance)", () => {
    expect(new MemberSuspendedError().message.toLowerCase()).not.toContain("credit");
  });
});
