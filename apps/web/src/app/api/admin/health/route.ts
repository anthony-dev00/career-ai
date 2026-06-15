/**
 * Org admin dashboard health.
 *
 * Org-scoped admin surface: members, invites, usage alerts, org settings.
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
  const [database, organizations, members, auth] = await Promise.all([
    checkDatabase(),
    checkTable("organization", () =>
      prisma.organization.count({ take: 1 } as never),
    ),
    checkTable("organizationMember", () =>
      prisma.organizationMember.count({ take: 1 } as never),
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
    organization: organizations,
    organizationMember: members,
    auth,
  };
  const body = summarize("web:admin", checks, [
    "database",
    "organization",
    "auth",
  ]);
  return NextResponse.json(body, { status: statusCode(body) });
}
