/**
 * Teacher console health.
 *
 * Covers the curriculum-manage surface used by teachers: invites, class
 * enrollment, peer review writes. DB + class table are critical; the auth
 * service ping is informational (degraded only) since auth has its own
 * dedicated monitor.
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
  const [database, classes, invites, auth] = await Promise.all([
    checkDatabase(),
    checkTable("class", () => prisma.class.count({ take: 1 } as never)),
    checkTable("classInviteCode", () =>
      prisma.classInviteCode.count({ take: 1 } as never),
    ),
    checkHttp(
      "auth",
      process.env.AUTH_APP_URL
        ? `${process.env.AUTH_APP_URL.replace(/\/$/, "")}/ready`
        : undefined,
    ),
  ]);

  const checks: Record<string, CheckResult> = {
    database,
    class: classes,
    classInviteCode: invites,
    auth,
  };
  const body = summarize("web:teacher", checks, ["database", "class"]);
  return NextResponse.json(body, { status: statusCode(body) });
}
