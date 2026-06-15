import { z } from "zod";
import { PRINT_APP_URL, PRINT_PDF_TIMEOUT_MS } from "@/lib/print";
import { getPrintSecret } from "@/lib/server/print-secret";

const pdfRequestSchema = z.object({
  templateId: z.string().min(1),
  doc: z.unknown(),
  fileName: z.string().min(1).optional(),
});

export async function POST(request: Request) {
  try {
    const payload = pdfRequestSchema.parse(await request.json());

    if (!PRINT_APP_URL) {
      return Response.json({ error: "Print service is not configured." }, { status: 503 });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PRINT_PDF_TIMEOUT_MS);

    const response = await fetch(`${PRINT_APP_URL}/api/pdf`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-print-secret": getPrintSecret(),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    }).finally(() => {
      clearTimeout(timeout);
    });

    if (!response.ok) {
      const detail = await response.text();
      return Response.json(
        { error: detail || "Print service failed." },
        { status: response.status },
      );
    }

    const pdfBytes = await response.arrayBuffer();
    const contentDisposition =
      response.headers.get("content-disposition") ||
      `attachment; filename="cv-template-${payload.templateId}.pdf"`;

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate PDF.";
    return Response.json({ error: message }, { status: 500 });
  }
}
