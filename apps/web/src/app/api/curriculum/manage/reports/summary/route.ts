import { NextRequest, NextResponse } from "next/server";

import { parseReportDateRange } from "@/lib/curriculum/manage-reports-api";
import {
  fetchMultiClassCompletionSummary,
  type MultiClassCompletionSummary,
} from "@/lib/curriculum/manage-reports";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type EnhancedClassSummary = MultiClassCompletionSummary & {
  teacherName: string;
  curriculumName: string;
  startsAt: string | null;
};

/**
 * GET /api/curriculum/manage/reports/summary
 * Org admin: completion summary for all org classes, with optional filters.
 * Teacher: own classes only (filters ignored).
 *
 * Query params: from, to, teacherId?, curriculumId?, startedAfter?, startedBefore?
 */
export async function GET(req: NextRequest) {
  try {
    const { userId, session } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = session?.user?.organizationId;
    if (!orgId) {
      return NextResponse.json(
        { error: "Organization context required" },
        { status: 400 },
      );
    }

    const range = parseReportDateRange(
      req.nextUrl.searchParams.get("from"),
      req.nextUrl.searchParams.get("to"),
    );
    if (!range.ok) return range.response;

    const membership = await prisma.organizationMember.findFirst({
      where: { userId, organizationId: orgId },
      select: { role: true },
    });
    const role = membership?.role ?? "STUDENT";
    const isOrgAdmin = role === "ORG_ADMIN";

    const sp = req.nextUrl.searchParams;
    const teacherIdFilter = isOrgAdmin ? (sp.get("teacherId") ?? "") : "";
    const curriculumIdFilter = isOrgAdmin ? (sp.get("curriculumId") ?? "") : "";
    const startedAfterRaw = isOrgAdmin ? (sp.get("startedAfter") ?? "") : "";
    const startedBeforeRaw = isOrgAdmin ? (sp.get("startedBefore") ?? "") : "";

    const classWhere = isOrgAdmin
      ? {
          organizationId: orgId,
          isActive: true,
          ...(teacherIdFilter ? { teacherId: teacherIdFilter } : {}),
          ...(curriculumIdFilter
            ? { curriculum: { templateId: curriculumIdFilter } }
            : {}),
          ...(startedAfterRaw || startedBeforeRaw
            ? {
                startsAt: {
                  ...(startedAfterRaw ? { gte: new Date(startedAfterRaw) } : {}),
                  ...(startedBeforeRaw ? { lte: new Date(startedBeforeRaw) } : {}),
                },
              }
            : {}),
        }
      : {
          organizationId: orgId,
          isActive: true,
          teacherId: userId,
        };

    const rows = await prisma.class.findMany({
      where: classWhere,
      select: {
        id: true,
        startsAt: true,
        teacher: { select: { name: true, email: true } },
        curriculum: {
          select: {
            template: { select: { name: true } },
          },
        },
      },
      orderBy: { name: "asc" },
    });

    const classIds = rows.map((r) => r.id);

    const metaByClassId = new Map(
      rows.map((r) => [
        r.id,
        {
          teacherName: r.teacher?.name ?? r.teacher?.email ?? "—",
          curriculumName: r.curriculum?.template?.name ?? "—",
          startsAt: r.startsAt ? r.startsAt.toISOString() : null,
        },
      ]),
    );

    const summaries = await fetchMultiClassCompletionSummary(
      classIds,
      range.from,
      range.to,
    );

    const enhanced: EnhancedClassSummary[] = summaries.map((s) => {
      const meta = metaByClassId.get(s.classId);
      return {
        ...s,
        teacherName: meta?.teacherName ?? "—",
        curriculumName: meta?.curriculumName ?? "—",
        startsAt: meta?.startsAt ?? null,
      };
    });

    return NextResponse.json({ classes: enhanced });
  } catch (e) {
    return apiErrorResponse(e, {
      logTag: "[curriculum/manage/reports/summary]",
    });
  }
}
