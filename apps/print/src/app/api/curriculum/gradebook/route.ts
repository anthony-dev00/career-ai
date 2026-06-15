import { z } from "zod";
import { requirePrintSecret } from "@/lib/adminAuth";
import { putDocInCache } from "@/lib/docCache";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const rowSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  overallLessonPercent: z.number(),
  units: z.array(
    z.object({
      unitId: z.string(),
      unitName: z.string(),
      lessonCompletionPercent: z.number().nullable(),
      quizAveragePercent: z.number().nullable(),
      testBestPercent: z.number().nullable(),
    }),
  ),
});

const gradebookRequestSchema = z.object({
  className: z.string(),
  classId: z.string(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  rows: z.array(rowSchema),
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

/**
 * Dynamically loads Playwright and returns its Chromium launcher if available.
 *
 * @returns The Playwright Chromium module (`chromium`) when Playwright can be imported, or `null` if the import fails or Playwright is unavailable.
 */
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

/**
 * Determine the base URL origin to use for building preview and asset links.
 *
 * Uses the `PRINT_APP_URL` environment variable if it is defined and not empty after trimming; otherwise derives the origin from the provided `request.url`.
 *
 * @param request - The incoming Request whose URL origin will be used if `PRINT_APP_URL` is not set
 * @returns The base origin (e.g., `https://example.com`) to use for generated URLs
 */
function resolveBaseUrl(request: Request) {
  const configured = process.env.PRINT_APP_URL;
  if (configured && configured.trim().length > 0) {
    return configured;
  }
  return new URL(request.url).origin;
}

/**
 * Generate a gradebook PDF from the provided gradebook payload and return it as a downloadable response.
 *
 * The request body must match the `gradebookRequestSchema` (includes `className`, `classId`, optional `from`/`to`, `rows`, and optional `fileName`). The handler stores the payload in a temporary cache, renders a preview page to PDF using Chromium when available, and streams the PDF back with an attachment filename.
 *
 * @param request - Incoming Request whose JSON body conforms to `gradebookRequestSchema`
 * @returns A Response containing the rendered PDF (`Content-Type: application/pdf`) with a `Content-Disposition: attachment; filename="..."` header on success; on failure returns a JSON error response (e.g., 503 when Chromium is unavailable, 500 on other errors)
 */
export async function POST(request: Request) {
  const denied = requirePrintSecret(request);
  if (denied) return denied;

  let browser: any = null;

  try {
    const json = await request.json();
    const parsed = gradebookRequestSchema.parse(json);

    const doc = {
      className: parsed.className,
      classId: parsed.classId,
      from: parsed.from,
      to: parsed.to,
      rows: parsed.rows,
    };

    const docId = putDocInCache(doc);
    const baseUrl = resolveBaseUrl(request);
    const previewUrl = new URL(
      `/curriculum/gradebook?docId=${encodeURIComponent(docId)}`,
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
      landscape: true,
      margin: { top: "12mm", right: "10mm", bottom: "12mm", left: "10mm" },
      printBackground: true,
      preferCSSPageSize: false,
    });

    await page.close();
    await browser.close();
    browser = null;

    const fileName =
      parsed.fileName?.trim() ||
      `${parsed.className.replace(/\s+/g, "-").toLowerCase()}-grades.pdf`;

    return new Response(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    logger.error({ error: String(error) }, "Gradebook PDF generation failed");
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gradebook PDF generation failed.",
      },
      { status: 500 },
    );
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
