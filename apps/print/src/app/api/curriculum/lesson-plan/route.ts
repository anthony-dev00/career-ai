import { z } from "zod";
import { requirePrintSecret } from "@/lib/adminAuth";
import { putDocInCache } from "@/lib/docCache";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const lessonSchema = z.object({
  title: z.string(),
  objective: z.string().nullable(),
  teksCode: z.string().nullable(),
  teksObjective: z.string().nullable(),
  vocabulary: z.array(z.string()),
  warmUp: z.string(),
  aiActivity: z.string(),
  reflection: z.string(),
  assessmentOverview: z.string(),
});

const lessonPlanRequestSchema = z.object({
  kind: z.enum(["single", "unit"]),
  className: z.string(),
  unitName: z.string(),
  lessons: z.array(lessonSchema),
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
 * POST JSON lesson-plan payload → cached doc → PDF (Playwright).
 */
export async function POST(request: Request) {
  const denied = requirePrintSecret(request);
  if (denied) return denied;

  let browser: unknown = null;

  try {
    const json = await request.json();
    const parsed = lessonPlanRequestSchema.parse(json);

    const doc = {
      kind: parsed.kind,
      className: parsed.className,
      unitName: parsed.unitName,
      lessons: parsed.lessons,
    };

    const docId = putDocInCache(doc);
    const baseUrl = resolveBaseUrl(request);
    const previewUrl = new URL(
      `/curriculum/lesson-plan?docId=${encodeURIComponent(docId)}`,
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

    const b = browser as { newPage: () => Promise<{
      goto: (url: string, options?: Record<string, unknown>) => Promise<void>;
      emulateMedia: (options: { media: "print" | "screen" }) => Promise<void>;
      evaluate: <T>(fn: () => Promise<T>) => Promise<T>;
      pdf: (options: Record<string, unknown>) => Promise<Uint8Array | Buffer>;
      close: () => Promise<void>;
    }> };
    const page = await b.newPage();
    await page.goto(previewUrl, { waitUntil: "networkidle", timeout: 60_000 });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    const pdfBuffer = await page.pdf({
      format: "A4",
      landscape: false,
      margin: { top: "12mm", right: "12mm", bottom: "12mm", left: "12mm" },
      printBackground: true,
      preferCSSPageSize: false,
    });

    await page.close();
    await (browser as { close: () => Promise<void> }).close();
    browser = null;

    const fileName =
      parsed.fileName?.trim() ||
      `${parsed.className.replace(/\s+/g, "-").toLowerCase()}-lesson-plan.pdf`;

    const bytes = new Uint8Array(
      Buffer.isBuffer(pdfBuffer)
        ? pdfBuffer
        : Buffer.from(pdfBuffer.buffer, pdfBuffer.byteOffset, pdfBuffer.byteLength),
    );
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    logger.error({ error: String(error) }, "Lesson plan PDF generation failed");
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Lesson plan PDF generation failed.",
      },
      { status: 500 },
    );
  } finally {
    if (browser) {
      await (browser as { close: () => Promise<void> }).close();
    }
  }
}
