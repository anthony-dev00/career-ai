import { randomBytes } from "node:crypto";

import { z } from "zod";

import { imageGenerationLogger } from "../logger";
import { generateImage } from "../lib/image-generation/generate-image";
import type { CurriculumImageType } from "../lib/image-generation/presets/curriculum";
import type { ImageGenerationContext } from "../lib/image-generation/types";

const CURRICULUM_IMAGE_TYPES: readonly CurriculumImageType[] = [
  "hero",
  "concept",
  "vocabulary",
  "activity",
  "realWorld",
  "summary",
  "default",
];

const requestSchema = z.object({
  feature: z.enum(["curriculum", "work-simulation"]),
  presetKey: z.string().min(1),
  query: z.string().min(1).max(500),
  title: z.string().max(500).optional(),
  description: z.string().max(4000).optional(),
  goal: z.string().max(1000).optional(),
  cluster: z.string().max(200).optional(),
  role: z.string().max(200).optional(),
  sessionId: z.string().max(200).optional(),
  forceRegenerate: z.boolean().optional().default(true),
});

function makeNonce() {
  return randomBytes(4).toString("hex");
}

export const regenerateImageRoute = {
  path: "/api/images/regenerate",
  method: "POST" as const,
  createHandler: async () => {
    return async (c: {
      req: { json: () => Promise<unknown> };
      json: (body: unknown, status?: number) => unknown;
    }) => {
      let rawBody: unknown;
      try {
        rawBody = await c.req.json();
      } catch {
        return c.json({ error: "Invalid JSON body." }, 400);
      }

      const parsed = requestSchema.safeParse(rawBody);
      if (!parsed.success) {
        return c.json(
          { error: "Invalid request.", details: parsed.error.flatten() },
          400,
        );
      }

      const payload = parsed.data;

      if (payload.feature === "curriculum") {
        if (!CURRICULUM_IMAGE_TYPES.includes(payload.presetKey as CurriculumImageType)) {
          return c.json(
            {
              error: `Invalid curriculum presetKey. Expected one of: ${CURRICULUM_IMAGE_TYPES.join(", ")}.`,
            },
            400,
          );
        }
      }

      const context: ImageGenerationContext = {
        feature: payload.feature,
        presetKey: payload.presetKey,
        title: payload.title,
        description: payload.description,
        goal: payload.goal,
        cluster: payload.cluster,
        role: payload.role,
        sessionId: payload.sessionId,
      };

      try {
        const result = await generateImage(payload.query, context, 1, {
          forceRegenerate: payload.forceRegenerate,
          variationNonce: payload.forceRegenerate ? makeNonce() : undefined,
        });

        const image = result.images[0];
        if (!image) {
          return c.json({ error: "No image was produced." }, 502);
        }

        return c.json({ url: image.url, description: image.description }, 200);
      } catch (error) {
        imageGenerationLogger.error("[regenerateImageRoute] Failed.", {
          message: error instanceof Error ? error.message : String(error),
          feature: payload.feature,
          presetKey: payload.presetKey,
        });
        return c.json({ error: "Image regeneration failed." }, 500);
      }
    };
  },
};
