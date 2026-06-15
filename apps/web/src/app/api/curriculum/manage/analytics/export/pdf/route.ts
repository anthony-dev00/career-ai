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
import { PRINT_APP_URL, PRINT_PDF_TIMEOUT_MS } from "@/lib/print";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getPrintSecret } from "@/lib/server/print-secret";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  section: z.enum([
    "overview",
    "classes",
    "teachers",
    "students",
    "engagement",
    "at-risk",
    "credits",
  ]),
  fileName: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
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

    const [org, dbUser] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, metadata: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true },
      }),
    ]);
    const orgName = org?.name ?? null;
    const orgMeta = org?.metadata as { logo?: string } | null;
    const orgLogoUrl = orgMeta?.logo ?? null;
    const printedBy = dbUser?.name ?? dbUser?.email ?? null;

    const body = bodySchema.parse(await req.json());
    const { section, fileName } = body;

    if (!isAdmin && (section === "teachers" || section === "credits")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!PRINT_APP_URL) {
      return NextResponse.json(
        { error: "Print service is not configured." },
        { status: 503 },
      );
    }

    // Fetch the section data
    const from = body.from ? new Date(body.from) : (() => { const d = new Date(); d.setDate(d.getDate() - 30); return d; })();
    const to = body.to ? new Date(body.to) : new Date();

    let sectionData: unknown;

    switch (section) {
      case "overview":
        sectionData = await fetchOrgAnalyticsSummary(organizationId, role, userId);
        break;
      case "classes":
        sectionData = await fetchClassesAnalyticsTable(organizationId, role, userId);
        break;
      case "teachers":
        sectionData = await fetchTeachersAnalyticsTable(organizationId);
        break;
      case "students":
      case "at-risk":
        sectionData = await fetchStudentReportRows({
          organizationId,
          classIdFilter: "",
          teacherIdFilter: role === "TEACHER" ? userId : "",
          curriculumIdFilter: "",
          startedAfterRaw: "",
          startedBeforeRaw: "",
          from,
          to,
          riskOnly: section === "at-risk",
          threshold: 70,
        });
        break;
      case "engagement":
        sectionData = await fetchEngagementTimeSeries(organizationId, role, userId, from, to);
        break;
      case "credits":
        sectionData = await fetchCreditsAnalytics(organizationId);
        break;
      default:
        sectionData = {};
    }

    const payload = {
      section,
      data: sectionData,
      fileName: fileName ?? `analytics-${section}-${new Date().toISOString().slice(0, 10)}.pdf`,
      generatedAt: new Date().toISOString(),
      orgName,
      orgLogoUrl,
      printedBy,
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PRINT_PDF_TIMEOUT_MS);

    const printRes = await fetch(
      `${PRINT_APP_URL}/api/curriculum/analytics-report/pdf`,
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
    const safeName = (payload.fileName).replace(/[^\w\-\.]+/g, "-").slice(0, 80);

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
      logTag: "[curriculum/manage/analytics/export/pdf]",
    }) as NextResponse;
  }
}
