import { fal } from "@fal-ai/client";

import { imageGenerationLogger } from "../../logger";

import { FAL_MODELS, type FalModelId } from "./types";

const FAL_GENERATION_TIMEOUT_MS = 90_000;
const FAL_API_KEY = process.env.FAL_API_KEY;

if (FAL_API_KEY) {
  fal.config({ credentials: FAL_API_KEY });
}

export type FalGenerationResult = {
  url: string;
  width: number;
  height: number;
};

// const RECRAFT_DEFAULT_STYLE = "digital_illustration/hand_drawn";
const RECRAFT_DEFAULT_STYLE = "digital_illustration/2d_art_poster";

/**
 * Invoke Fal.ai to generate a single image.
 *
 * Returns `null` (not throws) on any failure — the caller's pipeline is
 * expected to fall back to Unsplash or surface a friendly empty result.
 * This keeps image generation non-blocking from the caller's perspective.
 *
 * Per-model input shapes:
 *   - schnell   → Flux schema, 4 inference steps.
 *   - krea      → Flux schema, 28 inference steps.
 *   - recraftV3 → Recraft schema: `style` lock, no inference-step control.
 */
export async function generateFalImage(
  prompt: string,
  width: number,
  height: number,
  model: FalModelId = FAL_MODELS.schnell,
  style?: string,
): Promise<FalGenerationResult | null> {
  if (!FAL_API_KEY) {
    imageGenerationLogger.warn("FAL_API_KEY is not configured.");
    return null;
  }

  // Recraft V3 on fal uses its own narrow input schema — accepts only
  // `prompt`, `image_size`, `style`, `colors`, `style_id`. Passing the
  // Flux-family fields (num_inference_steps, guidance_scale,
  // enable_safety_checker, num_images) returns 422 Unprocessable Entity.
  const input =
    model === FAL_MODELS.recraftV3
      ? {
          prompt,
          image_size: { width, height },
          style: style ?? RECRAFT_DEFAULT_STYLE,
        }
      : {
          prompt,
          image_size: { width, height },
          num_images: 1,
          num_inference_steps: model === FAL_MODELS.schnell ? 4 : 28,
          guidance_scale: 3.5,
          // Safety checker is ON by default. Prompts are assembled from
          // user-controlled fields (query/title/description/goal/cluster/
          // role) with only length validation at the route boundary, so
          // an adversarial payload could otherwise produce inappropriate
          // imagery. Set FAL_DISABLE_SAFETY_CHECKER=true only with
          // additional abuse controls in front of the route.
          enable_safety_checker:
            process.env.FAL_DISABLE_SAFETY_CHECKER !== "true",
        };

  try {
    const result = await fal.subscribe(model, {
      input,
      pollInterval: 1000,
      timeout: FAL_GENERATION_TIMEOUT_MS,
    });

    const image = result.data?.images?.[0];
    if (!image?.url) {
      imageGenerationLogger.error("[fal] Returned no image.", {
        prompt: prompt.slice(0, 200),
        model,
      });
      return null;
    }

    return {
      url: image.url,
      width: "width" in image ? (image.width ?? width) : width,
      height: "height" in image ? (image.height ?? height) : height,
    };
  } catch (error) {
    imageGenerationLogger.error("[fal] Generation failed.", {
      prompt: prompt.slice(0, 200),
      model,
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
      code: (error as { code?: string })?.code,
    });
    return null;
  }
}
