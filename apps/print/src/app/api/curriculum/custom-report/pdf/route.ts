import { z } from "zod";
import { requirePrintSecret } from "@/lib/adminAuth";
import { putDocInCache } from "@/lib/docCache";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const bodySchema = z.object({
  title: z.string(),
  sections: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      data: z.unknown(),
      fields: z.array(z.string()),
      includeCharts: z.boolean(),
    }),
  ),
  generatedAt: z.string().optional(),
  filtersApplied: z.string().optional(),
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

export async function POST(request: Request) {
  const denied = requirePrintSecret(request);
  if (denied) return denied;

  let browser: any = null;

  try {
    const json = await request.json();
    const parsed = bodySchema.parse(json);

    const doc = {
      title: parsed.title,
      sections: parsed.sections,
      generatedAt: parsed.generatedAt ?? new Date().toISOString(),
      filtersApplied: parsed.filtersApplied ?? "",
    };

    const docId = putDocInCache(doc);
    const baseUrl = resolveBaseUrl(request);
    const previewUrl = new URL(
      `/curriculum/custom-report?docId=${encodeURIComponent(docId)}`,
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
      landscape: false,
      margin: { top: "12mm", right: "12mm", bottom: "14mm", left: "12mm" },
      printBackground: true,
      preferCSSPageSize: false,
    });

    await page.close();
    await browser.close();
    browser = null;

    const fileName =
      parsed.fileName?.trim() ||
      `custom-report-${new Date().toISOString().slice(0, 10)}.pdf`;

    return new Response(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    logger.error({ error: String(error) }, "Custom report PDF generation failed");
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Custom report PDF generation failed.",
      },
      { status: 500 },
    );
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
