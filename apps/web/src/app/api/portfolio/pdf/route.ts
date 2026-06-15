import { NextRequest, NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getPrintSecret } from "@/lib/server/print-secret";
import { PRINT_APP_URL, PRINT_PDF_TIMEOUT_MS } from "@/lib/print";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    if (!PRINT_APP_URL) {
      return NextResponse.json({ error: "Print service is not configured." }, { status: 503 });
    }


    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PRINT_PDF_TIMEOUT_MS);

    const response = await fetch(`${PRINT_APP_URL}/api/portfolio/pdf`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-print-secret": getPrintSecret(),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    }).finally(() => {
      clearTimeout(timeout);
    });

    if (!response.ok) {
      const detail = await response.text();
      const message =
        response.status >= 500 ? "Print service failed." : detail || "Print service failed.";
      return NextResponse.json({ error: message }, { status: response.status });
    }

    const pdfBytes = await response.arrayBuffer();
    const contentDisposition =
      response.headers.get("content-disposition") ||
      `attachment; filename="Portfolio.pdf"`;

    return new NextResponse(pdfBytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to generate portfolio PDF.",
      logTag: "[portfolio/pdf][POST]",
    });
  }
}
