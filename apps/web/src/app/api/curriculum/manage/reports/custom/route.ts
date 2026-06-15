import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import {
  fetchOrgAnalyticsSummary,
  fetchClassesAnalyticsTable,
  fetchTeachersAnalyticsTable,
  fetchEngagementTimeSeries,
  fetchCreditsAnalytics,
} from "@/lib/curriculum/analytics-queries";
import { fetchStudentReportRows } from "@/lib/curriculum/manage-reports-students";
import { SECTION_DEFS } from "@/lib/curriculum/custom-report-config";
import { PRINT_APP_URL, PRINT_PDF_TIMEOUT_MS } from "@/lib/print";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getPrintSecret } from "@/lib/server/print-secret";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  title: z.string().max(120).default("Custom Analytics Report"),
  sections: z.array(
    z.object({
      id: z.string(),
      fields: z.array(z.string()),
      includeCharts: z.boolean().default(true),
    }),
  ),
  filters: z
    .object({
      from: z.string().optional(),
      to: z.string().optional(),
      classId: z.string().optional(),
      className: z.string().max(120).optional(),
      teacherId: z.string().optional(),
    })
    .optional(),
  fileName: z.string().optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) return access.response as NextResponse;

    const { organizationId, role } = access.membership;
    const isAdmin = canAdministerOrg(role);

    const body = bodySchema.parse(await req.json());
    const { title, sections, filters, fileName } = body;

    if (!PRINT_APP_URL) {
      return NextResponse.json(
        { error: "Print service is not configured." },
        { status: 503 },
      );
    }

    // Validate section IDs and role-gate admin-only sections
    const validSectionIds = new Set(SECTION_DEFS.map((s) => s.id));
    const adminOnlyIds = new Set(
      SECTION_DEFS.filter((s) => s.adminOnly).map((s) => s.id),
    );

    // Build per-section allowed field ID sets for validation
    const sectionFieldIds = new Map<string, Set<string>>(
      SECTION_DEFS.map((s) => [s.id, new Set(s.fields.map((f) => f.id))]),
    );

    for (const sec of sections) {
      if (!validSectionIds.has(sec.id)) {
        return NextResponse.json(
          { error: `Unknown section: ${sec.id}` },
          { status: 400 },
        );
      }
      if (!isAdmin && adminOnlyIds.has(sec.id)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      // Strip any field IDs not defined in SECTION_DEFS (defence-in-depth)
      const allowed = sectionFieldIds.get(sec.id)!;
      sec.fields = sec.fields.filter((f) => allowed.has(f));
    }

    // Teachers cannot filter by other teachers — strip teacherId regardless of what was sent
    const safeTeacherId = isAdmin ? (filters?.teacherId ?? "") : "";

    const from = filters?.from ? new Date(filters.from) : (() => {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      return d;
    })();
    const to = filters?.to ? new Date(filters.to) : new Date();

    // Fetch data for each section
    const sectionDatas = await Promise.all(
      sections.map(async (sec) => {
        const def = SECTION_DEFS.find((s) => s.id === sec.id)!;
        let data: unknown;

        switch (sec.id) {
          case "overview":
            data = await fetchOrgAnalyticsSummary(organizationId, role, userId);
            break;
          case "classes":
            data = await fetchClassesAnalyticsTable(organizationId, role, userId);
            break;
          case "teachers":
            data = await fetchTeachersAnalyticsTable(organizationId);
            break;
          case "students":
            data = await fetchStudentReportRows({
              organizationId,
              classIdFilter: filters?.classId ?? "",
              teacherIdFilter: role === "TEACHER" ? userId : safeTeacherId,
              curriculumIdFilter: "",
              startedAfterRaw: "",
              startedBeforeRaw: "",
              from,
              to,
              riskOnly: false,
              threshold: 70,
            });
            break;
          case "at-risk":
            data = await fetchStudentReportRows({
              organizationId,
              classIdFilter: filters?.classId ?? "",
              teacherIdFilter: role === "TEACHER" ? userId : safeTeacherId,
              curriculumIdFilter: "",
              startedAfterRaw: "",
              startedBeforeRaw: "",
              from,
              to,
              riskOnly: true,
              threshold: 70,
            });
            break;
          case "engagement":
            data = await fetchEngagementTimeSeries(organizationId, role, userId, from, to);
            break;
          case "credits":
            data = await fetchCreditsAnalytics(organizationId);
            break;
          default:
            data = {};
        }

        return {
          id: sec.id,
          label: def.label,
          data,
          fields: sec.fields,
          includeCharts: sec.includeCharts,
        };
      }),
    );

    // Build filtersApplied string
    const filterParts: string[] = [];
    if (filters?.from || filters?.to) {
      const fromStr = filters.from ?? "—";
      const toStr = filters.to ?? "—";
      filterParts.push(`Date: ${fromStr} – ${toStr}`);
    }
    if (filters?.classId) {
      filterParts.push(`Class: ${filters.className?.trim() || filters.classId}`);
    }
    if (safeTeacherId) {
      filterParts.push(`Teacher filtered`);
    }
    const filtersApplied = filterParts.length > 0 ? filterParts.join("; ") : "None";

    const payload = {
      title,
      generatedAt: new Date().toISOString(),
      filtersApplied,
      sections: sectionDatas,
      fileName: fileName ?? `custom-report-${new Date().toISOString().slice(0, 10)}.pdf`,
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PRINT_PDF_TIMEOUT_MS);

    const printRes = await fetch(
      `${PRINT_APP_URL}/api/curriculum/custom-report/pdf`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-print-secret": getPrintSecret(),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      },
    ).finally(() => clearTimeout(timeout));

    if (!printRes.ok) {
      const detail = await printRes.text().catch(() => "");
      return NextResponse.json(
        { error: detail || "PDF generation failed" },
        { status: printRes.status >= 500 ? 502 : printRes.status },
      );
    }

    const pdfBytes = await printRes.arrayBuffer();
    const safeName = payload.fileName.replace(/[^\w\-\.]+/g, "-").slice(0, 80);

    return new NextResponse(pdfBytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return apiErrorResponse(e, {
      logTag: "[curriculum/manage/reports/custom]",
    }) as NextResponse;
  }
}
