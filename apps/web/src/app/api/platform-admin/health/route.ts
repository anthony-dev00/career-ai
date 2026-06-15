/**
 * Platform admin (cross-tenant) health.
 *
 * The /admin platform surface — used by Thorne staff (Sirshak, Iven, Christian).
 * Touches admin assignment, audit log, and org curriculum subscriptions.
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
  const [database, adminAssign, auditLog, ai] = await Promise.all([
    checkDatabase(),
    checkTable("adminOrganizationAssignment", () =>
      prisma.adminOrganizationAssignment.count({ take: 1 } as never),
    ),
    checkTable("adminAuditLog", () =>
      prisma.adminAuditLog.count({ take: 1 } as never),
    ),
    // Platform admin runs curriculum-generation batches → AI service critical.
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
    adminOrganizationAssignment: adminAssign,
    adminAuditLog: auditLog,
    ai,
  };
  // adminAuditLog write path is critical for compliance.
  const body = summarize("web:platform-admin", checks, [
    "database",
    "adminAuditLog",
  ]);
  return NextResponse.json(body, { status: statusCode(body) });
}
