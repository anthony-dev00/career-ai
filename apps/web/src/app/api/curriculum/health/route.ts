/**
 * Curriculum surface health.
 *
 * Verifies the curriculum reading path for students: DB reachable, curriculum
 * tables queryable, AI service alive (lesson/quiz gen depends on it).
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
  const [database, lessons, classes, ai] = await Promise.all([
    checkDatabase(),
    checkTable("curriculumLesson", () =>
      prisma.curriculumLesson.count({ take: 1 } as never),
    ),
    checkTable("class", () => prisma.class.count({ take: 1 } as never)),
    checkHttp(
      "ai",
      (() => {
        const u = process.env.AI_SERVER_URL ?? process.env.MASTRA_BASE_URL;
        return u ? `${u.replace(/\/$/, "")}/api/ready` : undefined;
      })(),
    ),
  ]);

  const checks: Record<string, CheckResult> = {
    database,
    curriculumLesson: lessons,
    class: classes,
    ai,
  };
  // DB + lesson table critical for student reads; AI degraded means no new
  // generations but existing content still serves.
  const body = summarize("web:curriculum", checks, ["database", "curriculumLesson"]);
  return NextResponse.json(body, { status: statusCode(body) });
}
