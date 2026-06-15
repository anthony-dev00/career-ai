/**
 * Health-check primitives shared across /api/<feature>/health route handlers.
 *
 * Two endpoint flavors:
 *   - /ready  : process is up, config loaded, can accept traffic. No deps.
 *   - /health : critical deps reachable. Returns 503 if any critical fails.
 *
 * Better Stack uptime monitors hit /health on a schedule. Load balancers and
 * deploy pipelines hit /ready.
 *
 * Security note: these endpoints are unauthenticated (Better Stack needs to
 * reach them). Raw error messages can leak DB hostnames, connection strings,
 * internal IPs, etc. We log the full error server-side via `logger` but only
 * surface a sanitized label in the JSON response when running in production.
 */

import { prisma } from "@thorneai/db";
import { redis } from "@/lib/cache";
import { logger } from "@/lib/logger";

export type CheckStatus = "ok" | "error" | "skipped";
export type CheckResult = {
  status: CheckStatus;
  latencyMs?: number;
  detail?: string;
};

export type HealthResponse = {
  status: "healthy" | "degraded" | "unhealthy";
  service: string;
  checks: Record<string, CheckResult>;
  uptime: number;
  timestamp: string;
};

/**
 * Sanitize an error for inclusion in a public health response.
 *
 * In dev/test we include the raw message so developers can diagnose locally.
 * In production we emit a generic label ("unreachable", "timeout", etc.) and
 * log the full error server-side for the on-call to inspect.
 */
function publicDetail(check: string, err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  logger.error({ check, err: raw }, `health check '${check}' failed`);
  if (process.env.NODE_ENV !== "production") return raw;
  // Categorize the failure without echoing implementation details.
  if (raw.toLowerCase().includes("timeout") || raw.toLowerCase().includes("abort")) {
    return "timeout";
  }
  if (raw.toLowerCase().includes("econnrefused") || raw.toLowerCase().includes("enotfound")) {
    return "unreachable";
  }
  return "error";
}

/** Postgres ping via Prisma. Critical for almost every endpoint. */
export async function checkDatabase(): Promise<CheckResult> {
  const start = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: "ok", latencyMs: Math.round(performance.now() - start) };
  } catch (err) {
    return {
      status: "error",
      latencyMs: Math.round(performance.now() - start),
      detail: publicDetail("database", err),
    };
  }
}

/** Redis ping. Cache layer; degraded (not unhealthy) if missing. */
export async function checkRedis(): Promise<CheckResult> {
  const start = performance.now();
  try {
    // Noop client returns "OK" too; treat as skipped when no REDIS_URL.
    if (!process.env.REDIS_URL) {
      return { status: "skipped", detail: "REDIS_URL not set" };
    }
    const pong = await redis.ping();
    return {
      status: pong === "PONG" ? "ok" : "error",
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      status: "error",
      latencyMs: Math.round(performance.now() - start),
      detail: publicDetail("redis", err),
    };
  }
}

/** HTTP probe against another service's /ready endpoint. 2s budget. */
export async function checkHttp(
  name: string,
  url: string | undefined,
): Promise<CheckResult> {
  if (!url) return { status: "skipped", detail: `${name} URL not set` };
  const start = performance.now();
  try {
    const res = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(2000),
      cache: "no-store",
    });
    return {
      status: res.ok ? "ok" : "error",
      latencyMs: Math.round(performance.now() - start),
      detail: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      status: "error",
      latencyMs: Math.round(performance.now() - start),
      detail: publicDetail(name, err),
    };
  }
}

/**
 * Verify a Prisma table is reachable (for feature-area health checks).
 * Uses count() with take:1 equivalent — cheap and proves the schema is wired.
 * The `name` is used for structured logging so a failed table check is easy
 * to attribute when on-call reads the logs.
 */
export async function checkTable<T>(
  name: string,
  query: () => Promise<T>,
): Promise<CheckResult> {
  const start = performance.now();
  try {
    await query();
    return { status: "ok", latencyMs: Math.round(performance.now() - start) };
  } catch (err) {
    return {
      status: "error",
      latencyMs: Math.round(performance.now() - start),
      detail: publicDetail(`table:${name}`, err),
    };
  }
}

/** Combine checks → overall status. "critical" keys gate healthy/unhealthy. */
export function summarize(
  service: string,
  checks: Record<string, CheckResult>,
  critical: string[],
): HealthResponse {
  const criticalFailed = critical.some((k) => checks[k]?.status === "error");
  const anyDegraded = Object.entries(checks).some(
    ([k, v]) => v.status === "error" && !critical.includes(k),
  );
  const status: HealthResponse["status"] = criticalFailed
    ? "unhealthy"
    : anyDegraded
      ? "degraded"
      : "healthy";

  return {
    status,
    service,
    checks,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  };
}

/** HTTP status code matching the response. 200 healthy/degraded, 503 unhealthy. */
export function statusCode(r: HealthResponse): 200 | 503 {
  return r.status === "unhealthy" ? 503 : 200;
}
