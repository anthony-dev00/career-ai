/**
 * AI Interviewer health (1-on-1 ElevenLabs voice agent).
 *
 * Deps: DB (session storage), ElevenLabs API key/agent ID (voice agent),
 * backend service (transcript scoring + persistence).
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
  const elevenLabsKey = process.env.ELEVENLABS_API_KEY ? "ok" : "error";
  const elevenLabsAgent =
    process.env.ELEVENLABS_AGENT_ID ?? process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID;
  const agentOk = elevenLabsAgent ? "ok" : "error";

  const backendUrl =
    process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_BACKEND_URL;

  const [database, sessions, backend] = await Promise.all([
    checkDatabase(),
    checkTable("interviewSession", () =>
      prisma.interviewSession.count({ take: 1 } as never),
    ),
    checkHttp(
      "backend",
      backendUrl ? `${backendUrl.replace(/\/$/, "")}/ready` : undefined,
    ),
  ]);

  const checks: Record<string, CheckResult> = {
    database,
    interviewSession: sessions,
    elevenlabs_api_key: { status: elevenLabsKey as "ok" | "error" },
    elevenlabs_agent_id: { status: agentOk as "ok" | "error" },
    backend,
  };

  // ElevenLabs creds critical — without them the voice agent can't connect.
  const body = summarize("web:interview", checks, [
    "database",
    "elevenlabs_api_key",
    "elevenlabs_agent_id",
  ]);
  return NextResponse.json(body, { status: statusCode(body) });
}
