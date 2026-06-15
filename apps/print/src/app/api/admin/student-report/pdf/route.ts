import { StudentReportPayloadSchema } from "@thorneai/types";
import type { BrowserContext } from "playwright";
import { z } from "zod";

import { requirePrintSecret } from "@/lib/adminAuth";
import { getBrowser } from "@/lib/browser";
import { putDocInCache } from "@/lib/docCache";

export const runtime = "nodejs";

const adminPdfRequestSchema = z.object({
  reportPayload: z.unknown(),
  fileName: z.string().min(1).optional(),
});

function resolveBaseUrl(request: Request) {
  const configured = process.env.PRINT_APP_URL;
  if (configured && configured.trim().length > 0) {
    return configured;
  }
  return new URL(request.url).origin;
}

export async function POST(request: Request) {
  // Pre-better-auth this endpoint verified an HS256 admin JWT in
  // `Authorization: Bearer ...`. The platform now mints RS256, so the
  // HS256 verifier broke this end-to-end after the migration. Switched
  // to the same shared-secret pattern used by every other print route:
  // admin authentication is already enforced upstream by apps/web's
  // `requireAdminPermission`, and the print service only needs to
  // confirm the caller is an internal trusted service.
  const denied = requirePrintSecret(request);
  if (denied) return denied;

  let context: BrowserContext | null = null;
  try {
    const parsed = adminPdfRequestSchema.parse(await request.json());
    const reportPayload = StudentReportPayloadSchema.parse(parsed.reportPayload);
    const docId = putDocInCache(reportPayload);
    const baseUrl = resolveBaseUrl(request);
    const previewUrl = new URL(
      `/admin/student-report?docId=${encodeURIComponent(docId)}`,
      baseUrl,
    ).toString();

    const browser = await getBrowser();
    context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(previewUrl, { waitUntil: "networkidle", timeout: 90_000 });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    const pdfBuffer = await page.pdf({
      format: "Letter",
      margin: { top: "0.5in", right: "0.5in", bottom: "0.5in", left: "0.5in" },
      printBackground: true,
      preferCSSPageSize: false,
    });

    await context.close();
    context = null;

    const fileName = parsed.fileName?.trim().length
      ? parsed.fileName.trim()
      : "student-progress-report.pdf";

    // Web Response BodyInit doesn't accept Node's Buffer or
    // Uint8Array<ArrayBufferLike> in @types/node ^22 (SharedArrayBuffer
    // is in the union). Copy into a fresh non-shared ArrayBuffer so the
    // body type matches `BodyInit` cleanly; allocation overhead is
    // negligible vs the PDF render that just ran.
    const ab = new ArrayBuffer(pdfBuffer.byteLength);
    new Uint8Array(ab).set(pdfBuffer);
    return new Response(ab, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const status =
      typeof error === "object" &&
      error !== null &&
      "status" in error &&
      typeof (error as { status?: unknown }).status === "number"
        ? ((error as { status: number }).status ?? 500)
        : 500;
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate admin student report PDF.",
      },
      { status },
    );
  } finally {
    if (context) {
      await context.close().catch(() => {});
    }
  }
}

