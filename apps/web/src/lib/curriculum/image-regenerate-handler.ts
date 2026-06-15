import { NextResponse } from "next/server";
import { z } from "zod";

import { regenerateImage } from "./image-regenerate";

const CURRICULUM_IMAGE_TYPES = [
  "hero",
  "concept",
  "vocabulary",
  "activity",
  "realWorld",
  "summary",
  "default",
] as const;

const regenerateRequestSchema = z.object({
  query: z.string().min(1).max(500),
  imageType: z.enum(CURRICULUM_IMAGE_TYPES),
  sectionHeading: z.string().max(200).optional().nullable(),
  surroundingText: z.string().max(2000).optional(),
  lessonTitle: z.string().max(500).optional(),
  lessonObjective: z.string().max(1000).optional().nullable(),
});

export type RegenerateImageRequest = z.infer<typeof regenerateRequestSchema>;

export async function handleImageRegenerate(
  req: Request,
  sessionId: string,
): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON in request body" },
      { status: 400 },
    );
  }

  const parsed = regenerateRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const {
    query,
    imageType,
    sectionHeading,
    surroundingText,
    lessonTitle,
    lessonObjective,
  } = parsed.data;

  const description = [sectionHeading, surroundingText]
    .filter((v): v is string => typeof v === "string" && v.length > 0)
    .join("\n\n");

  try {
    const result = await regenerateImage({
      feature: "curriculum",
      presetKey: imageType,
      query,
      title: lessonTitle,
      description: description || undefined,
      goal: lessonObjective ?? undefined,
      sessionId,
      forceRegenerate: true,
    });

    return NextResponse.json(
      { url: result.url, description: result.description },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Image regeneration failed.",
      },
      { status: 502 },
    );
  }
}
