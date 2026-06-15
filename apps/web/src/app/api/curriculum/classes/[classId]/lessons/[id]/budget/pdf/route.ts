import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { PRINT_APP_URL } from "@/lib/print";
import { getPrintSecret } from "@/lib/server/print-secret";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; id: string }> };

/**
 * Generate and return a budget-plan PDF for a class lesson while enforcing access control.
 *
 * Authenticates the requester, verifies they are either an active student in the class, the class teacher,
 * or an organization admin; validates the request body contains a `plan` object; forwards the `plan` to the configured
 * print service to produce a PDF; and returns the generated PDF as a downloadable attachment.
 *
 * Returns JSON error responses with appropriate HTTP status codes when authentication, authorization, request validation,
 * configuration, or print-service errors occur.
 *
 * @returns A NextResponse containing the generated PDF as an `application/pdf` attachment named "budget-plan.pdf" on success; otherwise a NextResponse with a JSON error message and an appropriate HTTP error status.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId } = await params;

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

    let body: { plan?: unknown };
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

    const printRes = await fetch(`${PRINT_APP_URL}/api/curriculum/budget`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-print-secret": getPrintSecret() },
      body: JSON.stringify({ plan, fileName: "budget-plan.pdf" }),
    });

    if (!printRes.ok) {
      const errText = await printRes.text().catch(() => "Unknown error");
      logger.error(
        { status: printRes.status, errText },
        "[budget/pdf] Print service error",
      );
      return NextResponse.json({ error: "PDF generation failed" }, { status: 502 });
    }

    const pdfBuffer = await printRes.arrayBuffer();

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="budget-plan.pdf"`,
        "Content-Length": String(pdfBuffer.byteLength),
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to generate budget PDF.",
      logTag: "[curriculum/budget/pdf][POST]",
    });
  }
}
