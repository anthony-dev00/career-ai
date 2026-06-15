/**
 * LMS (student dashboard) health.
 *
 * Distinct from /api/curriculum/health: this covers the dashboard surface
 * where students see their classes, enrollment status, announcements, and
 * progress — not the lesson reader itself.
 */

import { NextResponse } from "next/server";
import { prisma } from "@thorneai/db";
import {
  checkDatabase,
  checkTable,
  statusCode,
  summarize,
  type CheckResult,
} from "@/lib/health";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const [database, enrollments, announcements, classes] = await Promise.all([
    checkDatabase(),
    checkTable("classEnrollment", () =>
      prisma.classEnrollment.count({ take: 1 } as never),
    ),
    checkTable("classAnnouncement", () =>
      prisma.classAnnouncement.count({ take: 1 } as never),
    ),
    checkTable("class", () => prisma.class.count({ take: 1 } as never)),
  ]);

  const checks: Record<string, CheckResult> = {
    database,
    classEnrollment: enrollments,
    classAnnouncement: announcements,
    class: classes,
  };
  const body = summarize("web:lms", checks, [
    "database",
    "class",
    "classEnrollment",
  ]);
  return NextResponse.json(body, { status: statusCode(body) });
}
