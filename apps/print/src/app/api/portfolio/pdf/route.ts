import { z } from "zod";
import { putDocInCache } from "@/lib/docCache";
import { verifyPrintSecret } from "@/lib/adminAuth";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

function sanitizeFileName(fileName: string) {
  const cleaned = fileName.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-");
  const withExt = cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
  return withExt.length > 0 ? withExt : "portfolio.pdf";
}

const portfolioItemSchema = z.object({
  id: z.string(),
  itemType: z.string(),
  title: z.string(),
  description: z.string().nullable().optional(),
  featured: z.boolean(),
  sourceScore: z.number().nullable().optional(),
  previewSnippet: z.string().nullable().optional(),
});

const portfolioPdfRequestSchema = z.object({
  studentName: z.string().nullable().optional(),
  studentEmail: z.string(),
  items: z.array(portfolioItemSchema),
  fileName: z.string().min(1).optional(),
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
  let browser: any = null;

  try {
    verifyPrintSecret(request);

    const json = await request.json();
    const parsedResult = portfolioPdfRequestSchema.safeParse(json);
    if (!parsedResult.success) {
      return Response.json({ error: "Invalid request payload." }, { status: 400 });
    }
    const parsed = parsedResult.data;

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

    const docId = putDocInCache(parsed);
    const baseUrl = resolveBaseUrl(request);
    const previewUrl = new URL(
      `/portfolio?docId=${encodeURIComponent(docId)}`,
      baseUrl,
    ).toString();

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
      format: "Letter",
      margin: { top: "18mm", right: "20mm", bottom: "18mm", left: "20mm" },
      printBackground: true,
      preferCSSPageSize: false,
    });

    await page.close();
    await browser.close();
    browser = null;

    const displayName = parsed.studentName || parsed.studentEmail;
    const safeName = displayName.replace(/[^a-zA-Z0-9\s-]/g, "").replace(/\s+/g, "-");
    const rawFileName = parsed.fileName?.trim() || `${safeName}-Portfolio.pdf`;
    const fileName = sanitizeFileName(rawFileName);

    return new Response(pdfBuffer, {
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
      typeof (error as { status: unknown }).status === "number" &&
      (error as { status: number }).status >= 400 &&
      (error as { status: number }).status <= 599
        ? (error as { status: number }).status
        : 500;

    const errorMessage =
      typeof error === "object" &&
      error !== null &&
      "message" in error &&
      typeof (error as { message: unknown }).message === "string"
        ? (error as { message: string }).message
        : String(error);

    if (status === 401 || status === 403) {
      logger.warn({ error: errorMessage, status }, "Portfolio PDF request rejected");
    } else {
      logger.error({ error: errorMessage, status }, "Portfolio PDF generation failed");
    }

    return Response.json(
      {
        error: "Portfolio PDF generation failed.",
      },
      { status },
    );
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
