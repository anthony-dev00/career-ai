import { z } from "zod";
import { requirePrintSecret } from "@/lib/adminAuth";
import { putDocInCache } from "@/lib/docCache";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const bodySchema = z.object({
  section: z.enum(["overview", "classes", "teachers", "students", "engagement", "at-risk", "credits"]),
  data: z.unknown(),
  generatedAt: z.string().optional(),
  fileName: z.string().optional(),
  orgName: z.string().optional().nullable(),
  orgLogoUrl: z.string().optional().nullable(),
  printedBy: z.string().optional().nullable(),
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
    const result = bodySchema.safeParse(json);
    if (!result.success) {
      return Response.json({ error: "Invalid request body", details: result.error.errors }, { status: 400 });
    }
    const parsed = result.data;

    const doc = {
      section: parsed.section,
      data: parsed.data,
      generatedAt: parsed.generatedAt ?? new Date().toISOString(),
      orgName: parsed.orgName ?? null,
      orgLogoUrl: parsed.orgLogoUrl ?? null,
      printedBy: parsed.printedBy ?? null,
    };

    const docId = putDocInCache(doc);
    const baseUrl = resolveBaseUrl(request);
    const previewUrl = new URL(
      `/curriculum/analytics-report?docId=${encodeURIComponent(docId)}`,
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

    const isLandscape = parsed.section === "classes" || parsed.section === "students" || parsed.section === "at-risk";

    const pdfBuffer = await page.pdf({
      format: "A4",
      landscape: isLandscape,
      margin: { top: "12mm", right: "10mm", bottom: "18mm", left: "10mm" },
      printBackground: true,
      preferCSSPageSize: false,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: `
        <div style="width:100%;font-family:Arial,sans-serif;font-size:9px;color:#94a3b8;text-align:center;padding:0 10mm;">
          Page <span class="pageNumber"></span> of <span class="totalPages"></span>
        </div>`,
    });

    await page.close();
    await browser.close();
    browser = null;

    const fileName =
      parsed.fileName?.trim() ||
      `analytics-${parsed.section}-${new Date().toISOString().slice(0, 10)}.pdf`;

    return new Response(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    logger.error({ error: String(error) }, "Analytics PDF generation failed");
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Analytics PDF generation failed.",
      },
      { status: 500 },
    );
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
