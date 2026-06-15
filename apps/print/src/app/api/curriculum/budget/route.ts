import { z } from "zod";
import { requirePrintSecret } from "@/lib/adminAuth";
import { putDocInCache } from "@/lib/docCache";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const budgetCategorySchema = z.object({
  id: z.string(),
  label: z.string(),
  monthlyAmount: z.number(),
  color: z.string().optional(),
});

const financialPlanSchema = z.object({
  monthlyIncome: z.number(),
  categories: z.array(budgetCategorySchema),
  salaryEntries: z.array(z.unknown()).optional(),
  lastUpdated: z.string(),
});

const requestSchema = z.object({
  plan: financialPlanSchema,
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
 * Attempt to dynamically load Playwright and return its Chromium binding.
 *
 * @returns The `chromium` export from Playwright if available, `null` otherwise.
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
 * Determine the base URL to use for building preview links.
 *
 * @param request - The incoming HTTP request; its origin is used if the environment variable is not set
 * @returns The value of `process.env.PRINT_APP_URL` when present and non-empty after trimming, otherwise the origin derived from `request.url`
 */
function resolveBaseUrl(request: Request) {
  const configured = process.env.PRINT_APP_URL;
  if (configured && configured.trim().length > 0) {
    return configured;
  }
  return new URL(request.url).origin;
}

/**
 * Accepts a JSON financial plan, stores it in cache, renders a preview page, and returns a downloadable PDF.
 *
 * The request body must match the expected schema; on success the response is the generated PDF with a
 * `Content-Disposition: attachment; filename="<name>"` header (defaults to "budget-plan.pdf").
 *
 * @returns A `Response` with status `200` and `Content-Type: application/pdf` containing the PDF bytes on success;
 * `503` JSON response if Playwright Chromium is unavailable; `500` JSON response with an error message on failure.
 */
export async function POST(request: Request) {
  const denied = requirePrintSecret(request);
  if (denied) return denied;

  let browser: unknown = null;

  try {
    const json = await request.json();
    const parsed = requestSchema.parse(json);

    const docId = putDocInCache(parsed.plan);
    const baseUrl = resolveBaseUrl(request);
    const previewUrl = new URL(
      `/curriculum/budget?docId=${encodeURIComponent(docId)}`,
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

    const b = browser as {
      newPage: () => Promise<{
        goto: (url: string, options?: Record<string, unknown>) => Promise<void>;
        emulateMedia: (options: { media: "print" | "screen" }) => Promise<void>;
        evaluate: <T>(fn: () => Promise<T>) => Promise<T>;
        pdf: (options: Record<string, unknown>) => Promise<Uint8Array | Buffer>;
        close: () => Promise<void>;
      }>;
    };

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

    const fileName = parsed.fileName?.trim() || "budget-plan.pdf";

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
    logger.error({ error: String(error) }, "Budget PDF generation failed");
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Budget PDF generation failed.",
      },
      { status: 500 },
    );
  } finally {
    if (browser) {
      await (browser as { close: () => Promise<void> }).close();
    }
  }
}
