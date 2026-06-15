/**
 * Liveness/health probe for the web app.
 *
 * Checks all critical upstream services so Better Stack can alert when any
 * dependency degrades. DB is critical → 503 on failure. Redis + sibling
 * services are degraded → still 200 but flagged.
 */

import { NextResponse } from "next/server";
import {
  checkDatabase,
  checkHttp,
  checkRedis,
  statusCode,
  summarize,
  type CheckResult,
} from "@/lib/health";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  // Canonical server-side env names (see docs/Environment/Web env reference.md).
  const aiUrl = process.env.AI_SERVER_URL ?? process.env.MASTRA_BASE_URL;
  const backendUrl = process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_BACKEND_URL;
  const printUrl = process.env.PRINT_APP_URL ?? process.env.NEXT_PUBLIC_PRINT_APP_URL;

  const [database, redis, auth, ai, backend, print] = await Promise.all([
    checkDatabase(),
    checkRedis(),
    // Fastify (apps/auth) exposes /ready at root.
    checkHttp("auth", joinReady(process.env.AUTH_APP_URL)),
    // Mastra (apps/ai) exposes /api/ready (custom apiRoutes namespace).
    checkHttp("ai", joinReady(aiUrl, "/api")),
    // FastAPI (apps/service) exposes /ready at root.
    checkHttp("backend", joinReady(backendUrl)),
    // Next.js (apps/print) exposes /api/ready.
    checkHttp("print", joinReady(printUrl, "/api")),
  ]);

  const checks: Record<string, CheckResult> = {
    database,
    redis,
    auth,
    ai,
    backend,
    print,
  };
  // DB is critical; sibling-service degradation is informative but doesn't
  // fail this app's own health (each peer alerts on its own monitor).
  const body = summarize("web", checks, ["database"]);
  return NextResponse.json(body, { status: statusCode(body) });
}

function joinReady(url: string | undefined, prefix = ""): string | undefined {
  if (!url) return undefined;
  return `${url.replace(/\/$/, "")}${prefix}/ready`;
}
