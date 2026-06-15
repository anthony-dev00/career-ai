import { z } from "zod";
import { requirePrintSecret } from "@/lib/adminAuth";
import { putDocInCache } from "@/lib/docCache";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const syllabusRequestSchema = z.object({
  templateName: z.string(),
  templateDescription: z.string(),
  grade: z.number(),
  totalWeeks: z.number(),
  units: z.array(z.unknown()),
  generatedAt: z.string().optional(),
  format: z.enum(["full", "compact"]).default("full"),
  fileName: z.string().optional(),
});

type ChromiumModule = {
  chromium: {
    launch: (options?: Record<string, unknown>) => Promise<{
      newPage: () => Promise<{
        goto: (url: string, options?: Record<string, unknown>) => Promise<void>;
        emulateMedia: (options: { media: "print" | "screen" }) => Promise<void>;
        evaluate: <T>(fn: () => Promise<T>) => Promise<T>;
        pdf: (options: Record<string, unknown>) => Promise<Uint8Array | Buffer>;
        close: () => Promise<void>;
      }>;
      close: () => Promise<void>;
    }>;
  };
};

async function loadPlaywrightChromium() {
  const dynamicImport = new Function(
    "specifier",
    "return import(specifier)",
  ) as (specifier: string) => Promise<unknown>;

  try {
    const playwright = (await dynamicImport("playwright")) as ChromiumModule;
    return playwright.chromium;
  } catch {
    return null;
  }
}

function resolveBaseUrl(request: Request) {
  const configured = process.env.PRINT_APP_URL;
  if (configured && configured.trim().length > 0) {
    return configured;
  }
  return new URL(request.url).origin;
}

/**
 * POST /api/curriculum/syllabus
 *
 * Accepts syllabus data, renders the preview page, and returns a PDF.
 */
export async function POST(request: Request) {
  const denied = requirePrintSecret(request);
  if (denied) return denied;

  let browser: any = null;

  try {
    const json = await request.json();
    const parsed = syllabusRequestSchema.parse(json);

    const doc = {
      ...parsed,
      generatedAt: parsed.generatedAt ?? new Date().toISOString(),
    };

    const docId = putDocInCache(doc);
    const baseUrl = resolveBaseUrl(request);
    const format = parsed.format ?? "full";
    const previewUrl = new URL(
      `/curriculum/syllabus?docId=${encodeURIComponent(docId)}&format=${format}`,
      baseUrl,
    ).toString();

    const chromium = await loadPlaywrightChromium();
    if (!chromium) {
      return Response.json(
        {
          error:
            "Playwright not available. Install dependencies to enable PDF generation.",
        },
        { status: 503 },
      );
    }

    browser = await chromium.launch({
      headless: true,
      args: ["--disable-dev-shm-usage", "--font-render-hinting=none"],
    });

    const page = await browser.newPage();
    await page.goto(previewUrl, { waitUntil: "networkidle", timeout: 60_000 });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    const pdfBuffer = await page.pdf({
      format: "A4",
      margin: { top: "20mm", right: "18mm", bottom: "20mm", left: "18mm" },
      printBackground: true,
      preferCSSPageSize: false,
    });

    await page.close();
    await browser.close();
    browser = null;

    const fileName =
      parsed.fileName?.trim() ||
      `${parsed.templateName.replace(/\s+/g, "-").toLowerCase()}-grade-${parsed.grade}-syllabus.pdf`;

    return new Response(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    logger.error({ error: String(error) }, "Syllabus PDF generation failed");
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Syllabus PDF generation failed.",
      },
      { status: 500 },
    );
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
