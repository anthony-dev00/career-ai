/**
 * Print service health.
 *
 * Print renders PDFs for CV/portfolio/curriculum docs. Critical deps: DB
 * (fetches the doc payloads); Chromium availability is implicit (the route
 * itself doesn't spawn a browser — we let the actual PDF route fail loudly).
 *
 * Unauthenticated endpoint — sanitize error details in prod to avoid leaking
 * internal DB hostnames or connection strings to external probes.
 */

import { NextResponse } from "next/server";
import { prisma } from "@thorneai/db";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function publicDetail(check: string, err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  logger.error({ check, err: raw }, `health check '${check}' failed`);
  if (process.env.NODE_ENV !== "production") return raw;
  const lower = raw.toLowerCase();
  if (lower.includes("timeout") || lower.includes("abort")) return "timeout";
  if (lower.includes("econnrefused") || lower.includes("enotfound")) return "unreachable";
  return "error";
}

export async function GET() {
  const checks: Record<string, { status: "ok" | "error"; latencyMs?: number; detail?: string }> = {};

  const start = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = { status: "ok", latencyMs: Math.round(performance.now() - start) };
  } catch (err) {
    checks.database = {
      status: "error",
      latencyMs: Math.round(performance.now() - start),
      detail: publicDetail("database", err),
    };
  }

  const healthy = checks.database.status === "ok";
  return NextResponse.json(
    {
      status: healthy ? "healthy" : "unhealthy",
      service: "print",
      checks,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
}
