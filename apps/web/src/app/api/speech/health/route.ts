/**
 * Speech Coach health.
 *
 * Deps: DB (sessions + transcripts), AI (speech coach + structure agents),
 * backend (LiveKit voice room + audio scoring), R2 (slide uploads via backend).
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

  const [database, sessions, transcripts, ai, backend] = await Promise.all([
    checkDatabase(),
    checkTable("speechCoachSession", () =>
      prisma.speechCoachSession.count({ take: 1 } as never),
    ),
    checkTable("speechCoachSessionTranscript", () =>
      prisma.speechCoachSessionTranscript.count({ take: 1 } as never),
    ),
    checkHttp(
      "ai",
      aiUrl ? `${aiUrl.replace(/\/$/, "")}/api/ready` : undefined,
    ),
    // Backend hosts LiveKit dispatch + audio scoring.
    checkHttp(
      "backend",
      backendUrl ? `${backendUrl.replace(/\/$/, "")}/ready` : undefined,
    ),
  ]);

  const checks: Record<string, CheckResult> = {
    database,
    speechCoachSession: sessions,
    speechCoachSessionTranscript: transcripts,
    ai,
    backend,
  };
  // Backend is critical — speech is voice-first; without LiveKit users can't
  // even start a session. AI degraded blocks scoring but session can complete.
  const body = summarize("web:speech", checks, [
    "database",
    "speechCoachSession",
    "backend",
  ]);
  return NextResponse.json(body, { status: statusCode(body) });
}
