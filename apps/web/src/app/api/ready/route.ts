/**
 * Readiness probe for the web app.
 *
 * Cheap: confirms the Node process is up and the runtime can serve traffic.
 * No DB, no Redis, no upstream pings. Used by load balancers and Better Stack
 * to verify "alive". For "wired up correctly" use /api/health.
 */

import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(
    {
      status: "ready",
      service: "web",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
    { status: 200 },
  );
}
