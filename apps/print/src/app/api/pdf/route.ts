import { getTemplate, normalizeCv } from "@thorneai/templates";
import type { BrowserContext } from "playwright";
import { z } from "zod";
import { requirePrintSecret } from "@/lib/adminAuth";
import { getBrowser } from "@/lib/browser";
import { putDocInCache } from "@/lib/docCache";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const pdfRequestSchema = z.object({
  templateId: z.string().min(1),
  doc: z.unknown(),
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
  const denied = requirePrintSecret(request);
  if (denied) return denied;

  let context: BrowserContext | null = null;

  try {
    const json = await request.json();
    const parsedRequest = pdfRequestSchema.parse(json);
    const template = getTemplate("cv", parsedRequest.templateId);

    if (!template) {
      return Response.json(
        { error: `Unknown template '${parsedRequest.templateId}'.` },
        { status: 404 },
      );
    }

    const validatedDoc = template.schema.safeParse(parsedRequest.doc);
    if (!validatedDoc.success) {
      return Response.json(
        {
          error: "Invalid CV document payload for selected template.",
          issues: validatedDoc.error.issues,
        },
        { status: 400 },
      );
    }

    // Normalize once to ensure defaults and computed fields are stable before print.
    const normalized = normalizeCv(validatedDoc.data);
    const docId = putDocInCache(normalized);
    const baseUrl = resolveBaseUrl(request);
    const previewUrl = new URL(
      `/cv/${template.id}?docId=${encodeURIComponent(docId)}`,
      baseUrl,
    ).toString();

    const browser = await getBrowser();
    context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(previewUrl, { waitUntil: "networkidle", timeout: 60_000 });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    const pdfBuffer = await page.pdf({
      format: template.meta.pageSize,
      margin: template.meta.margins,
      printBackground: true,
      preferCSSPageSize: false,
    });

    await context.close();
    context = null;

    const fileName = parsedRequest.fileName?.trim().length
      ? parsedRequest.fileName.trim()
      : `cv-template-${template.id}.pdf`;

    // Web Response BodyInit doesn't accept Node's Buffer or
    // Uint8Array<ArrayBufferLike> in @types/node ^22. Copy into a
    // fresh non-shared ArrayBuffer so the body type matches BodyInit.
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
    logger.error({ error: String(error) }, "Print API failed");
    return Response.json(
      {
        error: error instanceof Error ? error.message : "PDF generation failed.",
      },
      { status: 500 },
    );
  } finally {
    if (context) {
      await context.close().catch(() => {});
    }
  }
}
