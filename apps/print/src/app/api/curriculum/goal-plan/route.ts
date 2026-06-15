import { z } from "zod";
import { requirePrintSecret } from "@/lib/adminAuth";
import { putDocInCache } from "@/lib/docCache";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const sectionSchema = z.object({
  id: z.string(),
  label: z.string(),
  type: z.enum(["text", "list", "timeline", "checklist"]),
  value: z.unknown(),
});

const milestoneSchema = z.object({
  id: z.string(),
  title: z.string(),
  dueDate: z.string().optional(),
  completed: z.boolean(),
});

const goalPlanSchema = z.object({
  templateType: z.string(),
  title: z.string(),
  sections: z.array(sectionSchema),
  milestones: z.array(milestoneSchema),
  lastUpdated: z.string(),
  teacherReview: z.unknown().optional(),
});

const requestSchema = z.object({
  plan: goalPlanSchema,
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
 * Attempts to load Playwright's Chromium interface via a dynamic import.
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
 * Determine the base URL to use when building preview links for PDF generation.
 *
 * Uses the `PRINT_APP_URL` environment variable when it is set and non-empty; otherwise derives the origin from the incoming request URL.
 *
 * @param request - The incoming HTTP request used to derive the origin when no environment override is provided
 * @returns The base URL string (either the configured `PRINT_APP_URL` or the request origin)
 */
function resolveBaseUrl(request: Request) {
  const configured = process.env.PRINT_APP_URL;
  if (configured && configured.trim().length > 0) {
    return configured;
  }
  return new URL(request.url).origin;
}

/**
 * Generate a PDF from a submitted goal-plan JSON payload and return it as an HTTP attachment.
 *
 * Accepts a request whose JSON body contains a `plan` (goal plan structure) and optional `fileName`.
 * The plan is cached, rendered via a headless Chromium preview, and the resulting PDF is returned.
 *
 * @param request - Incoming HTTP request with a JSON body: `{ plan: { ... }, fileName?: string }`
 * @returns An HTTP Response containing the generated PDF as an attachment with status 200 on success;
 *          returns a JSON error with status 503 if Playwright/Chromium is unavailable, or status 500 on other failures.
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
      `/curriculum/goal-plan?docId=${encodeURIComponent(docId)}`,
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

    const rawName = parsed.fileName?.trim() || `${parsed.plan.title.replace(/\s+/g, "-").toLowerCase()}.pdf`;
    const fileName = rawName.endsWith(".pdf") ? rawName : `${rawName}.pdf`;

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
    logger.error({ error: String(error) }, "Goal plan PDF generation failed");
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Goal plan PDF generation failed.",
      },
      { status: 500 },
    );
  } finally {
    if (browser) {
      await (browser as { close: () => Promise<void> }).close();
    }
  }
}
