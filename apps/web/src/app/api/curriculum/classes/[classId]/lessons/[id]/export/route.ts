import { NextRequest, NextResponse } from "next/server";

import { requireTeacherClassAccess } from "@/lib/curriculum/teacher-class-access";
import { loadLessonPlanExportPayload } from "@/lib/curriculum/lesson-plan-export";
import { PRINT_APP_URL, PRINT_PDF_TIMEOUT_MS } from "@/lib/print";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getPrintSecret } from "@/lib/server/print-secret";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; id: string }> };

/**
 * Lesson plan PDF export (GET, query format=pdf). TEKS-aligned template via print service.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const { classId, id: lessonId } = await params;
    const format = req.nextUrl.searchParams.get("format") ?? "pdf";
    if (format !== "pdf") {
      return NextResponse.json({ error: "format must be pdf" }, { status: 400 });
    }

    const auth = await requireTeacherClassAccess(
      userId,
      session?.user?.organizationId,
      classId,
    );
    if (!auth.ok) return auth.response;

    const payload = await loadLessonPlanExportPayload(
      auth.data.classId,
      lessonId,
    );
    if (!payload) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    if (!PRINT_APP_URL) {
      return NextResponse.json(
        { error: "Print service is not configured." },
        { status: 503 },
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PRINT_PDF_TIMEOUT_MS);

    const printRes = await fetch(`${PRINT_APP_URL}/api/curriculum/lesson-plan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-print-secret": getPrintSecret(),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (!printRes.ok) {
      const detail = await printRes.text().catch(() => "");
      return NextResponse.json(
        { error: detail || "PDF generation failed" },
        { status: printRes.status >= 500 ? 502 : printRes.status },
      );
    }

    const pdfBytes = await printRes.arrayBuffer();
    const name = payload.fileName ?? "lesson-plan.pdf";
    return new NextResponse(pdfBytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to export lesson plan.",
      logTag: "[curriculum/lessons/export][GET]",
    });
  }
}
