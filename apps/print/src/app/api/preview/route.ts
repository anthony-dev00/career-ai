import { getTemplate, normalizeCv } from "@thorneai/templates";
import { z } from "zod";
import { requirePrintSecret } from "@/lib/adminAuth";
import { putDocInCache } from "@/lib/docCache";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const previewRequestSchema = z.object({
  templateId: z.string().min(1),
  doc: z.unknown(),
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

  try {
    const json = await request.json();
    const parsed = previewRequestSchema.parse(json);
    const template = getTemplate("cv", parsed.templateId);

    if (!template) {
      return Response.json(
        { error: `Unknown template '${parsed.templateId}'.` },
        { status: 404 },
      );
    }

    const validatedDoc = template.schema.safeParse(parsed.doc);
    if (!validatedDoc.success) {
      return Response.json(
        {
          error: "Invalid CV document payload for selected template.",
          issues: validatedDoc.error.issues,
        },
        { status: 400 },
      );
    }

    const normalized = normalizeCv(validatedDoc.data);
    const docId = putDocInCache(normalized);
    const baseUrl = resolveBaseUrl(request);
    const previewPath = `/cv/${template.id}?docId=${encodeURIComponent(docId)}&embed=1`;
    const previewUrl = new URL(previewPath, baseUrl).toString();

    return Response.json(
      {
        templateId: template.id,
        docId,
        previewUrl,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    logger.error({ error: String(error) }, "Preview API failed");
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to build preview doc.",
      },
      { status: 500 },
    );
  }
}
