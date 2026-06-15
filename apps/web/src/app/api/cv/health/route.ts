/**
 * CV Analysis + Builder health.
 *
 * Deps: DB (analysis sessions, builder drafts), AI (section extractor/analyzer
 * agents), backend (PDF parse + R2 upload pipeline).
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

  const [database, sessions, drafts, ai, backend] = await Promise.all([
    checkDatabase(),
    checkTable("cvAnalysisSession", () =>
      prisma.cVAnalysisSession.count({ take: 1 } as never),
    ),
    checkTable("cvBuilderDraft", () =>
      prisma.cVBuilderDraft.count({ take: 1 } as never),
    ),
    checkHttp(
      "ai",
      aiUrl ? `${aiUrl.replace(/\/$/, "")}/api/ready` : undefined,
    ),
    checkHttp(
      "backend",
      backendUrl ? `${backendUrl.replace(/\/$/, "")}/ready` : undefined,
    ),
  ]);

  const checks: Record<string, CheckResult> = {
    database,
    cvAnalysisSession: sessions,
    cvBuilderDraft: drafts,
    ai,
    backend,
  };
  // Backend critical — without it CV PDFs can't parse. AI degraded means
  // existing analyses still readable but no new ones.
  const body = summarize("web:cv", checks, [
    "database",
    "cvAnalysisSession",
    "backend",
  ]);
  return NextResponse.json(body, { status: statusCode(body) });
}
