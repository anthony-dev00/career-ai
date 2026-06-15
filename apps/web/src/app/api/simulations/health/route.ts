/**
 * Work Simulation health.
 *
 * Covers: scene rendering, interaction agent voice calls, choice/classify/
 * description scoring. Deps: DB, Mastra (scene generation + scorer agents),
 * backend (Celery scoring + LiveKit voice rooms).
 */

import { NextResponse } from "next/server";
import { prisma } from "@thorneai/db";
import {
  checkDatabase,
  checkHttp,
  checkTable,
  statusCode,
  summarize,
  type CheckResult,
} from "@/lib/health";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const aiUrl = process.env.AI_SERVER_URL ?? process.env.MASTRA_BASE_URL;
  const backendUrl =
    process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_BACKEND_URL;

  const [database, sessions, scenes, ai, backend] = await Promise.all([
    checkDatabase(),
    checkTable("simulationSession", () =>
      prisma.simulationSession.count({ take: 1 } as never),
    ),
    checkTable("simulationScene", () =>
      prisma.simulationScene.count({ take: 1 } as never),
    ),
    checkHttp(
      "ai",
      aiUrl ? `${aiUrl.replace(/\/$/, "")}/api/ready` : undefined,
    ),
    // Interaction scenes route voice through the backend (Celery + LiveKit).
    checkHttp(
      "backend",
      backendUrl ? `${backendUrl.replace(/\/$/, "")}/ready` : undefined,
    ),
  ]);

  const checks: Record<string, CheckResult> = {
    database,
    simulationSession: sessions,
    simulationScene: scenes,
    ai,
    backend,
  };

  // DB + scene table critical (existing sims must serve). AI + backend
  // degraded means no new scoring/voice but reads still work.
  const body = summarize("web:simulations", checks, [
    "database",
    "simulationScene",
  ]);
  return NextResponse.json(body, { status: statusCode(body) });
}
