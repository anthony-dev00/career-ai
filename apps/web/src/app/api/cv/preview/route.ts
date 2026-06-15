import { z } from "zod";

import { PRINT_APP_URL, PRINT_PREVIEW_TIMEOUT_MS } from "@/lib/print";
import { getPrintSecret } from "@/lib/server/print-secret";

const previewRequestSchema = z.object({
  templateId: z.string().min(1),
  doc: z.unknown(),
});

const PRINT_PREVIEW_UNAVAILABLE_MESSAGE =
  "Resume preview is temporarily unavailable. Start the print service and refresh the preview.";

function isFetchFailure(error: unknown): boolean {
  if (!(error instanceof TypeError)) return false;
  if (error.message.toLowerCase().includes("fetch failed")) return true;
  const cause = (error as { cause?: { code?: string } }).cause;
  return (
    cause?.code === "ECONNREFUSED" ||
    cause?.code === "ENOTFOUND" ||
    cause?.code === "ECONNRESET"
  );
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export async function POST(request: Request) {
  try {
    const payload = previewRequestSchema.parse(await request.json());

    if (!PRINT_APP_URL) {
      return Response.json({ error: PRINT_PREVIEW_UNAVAILABLE_MESSAGE }, { status: 503 });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PRINT_PREVIEW_TIMEOUT_MS);

    const response = await fetch(`${PRINT_APP_URL}/api/preview`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-print-secret": getPrintSecret(),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    }).finally(() => {
      clearTimeout(timeout);
    });

    if (!response.ok) {
      const detail = await response.text();
      return Response.json(
        { error: detail || "Print preview service failed." },
        { status: response.status },
      );
    }

    const data = await response.json();
    return Response.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (isFetchFailure(error)) {
      return Response.json(
        { error: PRINT_PREVIEW_UNAVAILABLE_MESSAGE },
        { status: 503 },
      );
    }

    if (isAbortError(error)) {
      return Response.json(
        { error: "Resume preview timed out. Please refresh the preview." },
        { status: 504 },
      );
    }

    return Response.json(
      { error: "Failed to generate preview." },
      { status: 500 },
    );
  }
}
