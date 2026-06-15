import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import type { GoalPlan } from "@thorneai/types/curriculum";
import { PRINT_APP_URL } from "@/lib/print";
import { getPrintSecret } from "@/lib/server/print-secret";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; id: string }> };

/**
 * Generates a PDF for a goal plan and returns it as an application/pdf attachment.
 *
 * Validates the authenticated user is enrolled in the class or is the class teacher / organization admin, parses a JSON body containing a `plan` object, forwards the plan to the configured print service, and streams the resulting PDF back to the client with appropriate Content-Type, Content-Disposition, and Content-Length headers.
 *
 * @param req - The incoming Next.js request containing the JSON body with a `plan` field.
 * @param params - Route parameters (expects `classId` and `id`).
 * @returns A Response containing the generated PDF (`application/pdf`) on success; on failure returns a JSON error response with an appropriate HTTP status code.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, id: _lessonId } = await params;

    const enrollment = await prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { isActive: true },
    });

    if (!enrollment?.isActive) {
      const cls = await prisma.class.findUnique({
        where: { id: classId },
        select: { teacherId: true, organizationId: true },
      });
      if (!cls) {
        return NextResponse.json({ error: "Class not found" }, { status: 404 });
      }
      const isTeacher = cls.teacherId === userId;
      const orgMembership = await prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: cls.organizationId,
            userId,
          },
        },
        select: { role: true },
      });
      const isOrgAdmin = orgMembership?.role === "ORG_ADMIN";
      if (!isTeacher && !isOrgAdmin) {
        return NextResponse.json(
          { error: "Not enrolled in this class" },
          { status: 403 },
        );
      }
    }

    let body: { plan?: GoalPlan };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const { plan } = body;
    if (!plan || typeof plan !== "object") {
      return NextResponse.json({ error: "Missing plan data" }, { status: 400 });
    }

    if (!PRINT_APP_URL) {
      return NextResponse.json({ error: "Print service is not configured." }, { status: 503 });
    }

    const printRes = await fetch(`${PRINT_APP_URL}/api/curriculum/goal-plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-print-secret": getPrintSecret() },
      body: JSON.stringify({
        plan,
        fileName: `${plan.title ?? "goal-plan"}.pdf`,
      }),
    });

    if (!printRes.ok) {
      const errText = await printRes.text().catch(() => "Unknown error");
      logger.error(
        { status: printRes.status, errText },
        "[goal-plan/pdf] Print service error",
      );
      return NextResponse.json({ error: "PDF generation failed" }, { status: 502 });
    }

    const pdfBuffer = await printRes.arrayBuffer();

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(plan.title ?? "goal-plan")}.pdf"`,
        "Content-Length": String(pdfBuffer.byteLength),
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to generate PDF.",
      logTag: "[curriculum/goal-plan/pdf][POST]",
    });
  }
}
