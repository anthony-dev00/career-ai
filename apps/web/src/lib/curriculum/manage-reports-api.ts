import { NextResponse } from "next/server";

/**
 * Parse optional ISO date range from query string. Returns 400 response if invalid.
 */
export function parseReportDateRange(
  fromRaw: string | null,
  toRaw: string | null,
):
  | { ok: false; response: NextResponse }
  | { ok: true; from: Date | null; to: Date | null } {
  if (!fromRaw && !toRaw) {
    return { ok: true, from: null, to: null };
  }
  if (!fromRaw || !toRaw) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Provide both from and to (ISO dates) or omit both" },
        { status: 400 },
      ),
    };
  }
  const from = new Date(fromRaw);
  const to = new Date(toRaw);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid from/to date format" },
        { status: 400 },
      ),
    };
  }
  return { ok: true, from, to };
}

/**
 * Parse at-risk threshold percent (default 70).
 */
export function parseThresholdPercent(raw: string | null): number {
  if (raw == null || raw === "") return 70;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 100) return 70;
  return n;
}
