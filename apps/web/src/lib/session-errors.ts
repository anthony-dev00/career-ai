// ── Types ──────────────────────────────────────────────────────────────

/** Matches the `type` prop on `UsageLimitBanner`. */
export type SessionErrorType =
  | "pool_exhausted"
  | "cap_reached"
  | "rate_limited"
  | "concurrency_limit"
  | "contract_expired"
  | "member_suspended";

export type SessionError =
  | { kind: "usage_limit"; type: SessionErrorType; resetsAt: string | null; message: string }
  | { kind: "generic"; message: string };

// ── Helpers ────────────────────────────────────────────────────────────

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function computeResetsAt(resetsIn: unknown): string | null {
  if (typeof resetsIn !== "number" || resetsIn <= 0) return null;
  return new Date(Date.now() + resetsIn).toISOString();
}

// ── Heading / body copy (mirrors UsageLimitBanner) ─────────────────────

const COPY: Record<SessionErrorType, { heading: string; body: string }> = {
  pool_exhausted: {
    heading: "Practice sessions unavailable",
    body: "New sessions cannot be started right now. Please try again later or contact your instructor.",
  },
  cap_reached: {
    heading: "Session limit reached",
    body: "You have reached your usage limit. Contact your instructor for more information.",
  },
  rate_limited: {
    heading: "You've been incredibly productive today",
    body: "Practice sessions will be available again soon.",
  },
  concurrency_limit: {
    heading: "Keep the momentum going",
    body: "You're already making progress in another session. Finish or end that one, and you'll be ready to start the next.",
  },
  contract_expired: {
    heading: "Practice access is paused for now",
    body: "Your organization's access window has ended. Your organization administrator can help restore it.",
  },
  member_suspended: {
    heading: "Practice is paused for now",
    body: "Your instructor can help you get back into sessions.",
  },
};

export function getSessionErrorCopy(type: SessionErrorType) {
  return COPY[type];
}

// ── Parser ─────────────────────────────────────────────────────────────

/**
 * Parse a non-OK API response into a structured `SessionError`.
 *
 * Handles two backend response shapes:
 *   Pattern A  { error: "msg", code: "CONCURRENCY_LIMIT", ...extras }
 *   Pattern B  { error: "POOL_EXHAUSTED", message: "msg", ...extras }
 */
export function parseSessionError(status: number, body: unknown): SessionError {
  if (!isRecord(body)) {
    return { kind: "generic", message: "An unexpected error occurred." };
  }

  const code = str(body.code);
  const errorField = str(body.error);
  const messageField = str(body.message) ?? str(body.detail);

  // ── Pattern A: explicit `code` field ──────────────────────────────
  if (code) {
    switch (code) {
      case "CONCURRENCY_LIMIT":
        return { kind: "usage_limit", type: "concurrency_limit", resetsAt: null, message: errorField ?? COPY.concurrency_limit.body };
      case "RATE_LIMITED":
        return { kind: "usage_limit", type: "rate_limited", resetsAt: computeResetsAt(body.resetsIn), message: errorField ?? COPY.rate_limited.body };
      case "CONTRACT_EXPIRED":
        return { kind: "usage_limit", type: "contract_expired", resetsAt: null, message: errorField ?? COPY.contract_expired.body };
      case "MEMBER_SUSPENDED":
        return { kind: "usage_limit", type: "member_suspended", resetsAt: null, message: errorField ?? COPY.member_suspended.body };
    }
  }

  // ── Pattern B: `error` field IS the code ──────────────────────────
  if (errorField === "POOL_EXHAUSTED") {
    return { kind: "usage_limit", type: "pool_exhausted", resetsAt: null, message: messageField ?? COPY.pool_exhausted.body };
  }
  if (errorField === "USER_CAP_REACHED") {
    return { kind: "usage_limit", type: "cap_reached", resetsAt: str(body.resetsAt as string) ?? null, message: messageField ?? COPY.cap_reached.body };
  }

  // ── Status-based fallback (INSUFFICIENT_CREDITS has no code) ──────
  if (status === 402) {
    return { kind: "usage_limit", type: "pool_exhausted", resetsAt: null, message: errorField ?? COPY.pool_exhausted.body };
  }

  // ── Generic fallback ──────────────────────────────────────────────
  return { kind: "generic", message: errorField ?? messageField ?? "An unexpected error occurred." };
}
