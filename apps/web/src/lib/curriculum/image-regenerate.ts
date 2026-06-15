const AI_SERVICE_URL = process.env.AI_SERVICE_URL ?? "http://localhost:4111";

export type RegenerateImageFeature = "curriculum" | "work-simulation";

export interface RegenerateImageInput {
  feature: RegenerateImageFeature;
  presetKey: string;
  query: string;
  title?: string;
  description?: string;
  goal?: string;
  cluster?: string;
  role?: string;
  sessionId?: string;
  forceRegenerate?: boolean;
}

export interface RegenerateImageResult {
  url: string;
  description: string | null;
}

export async function regenerateImage(
  input: RegenerateImageInput,
): Promise<RegenerateImageResult> {
  const response = await fetch(`${AI_SERVICE_URL}/api/images/regenerate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // Shared secret with apps/ai — every internal call must carry it,
      // otherwise apps/ai responds 403 (mirrors apps/service's gate).
      "x-internal-secret": process.env.INTERNAL_SECRET ?? "",
    },
    // `forceRegenerate: true` is the whole point of this helper — spread
    // `input` first so caller-supplied fields land, then hard-set the
    // flag so a bad caller can't silently disable the force.
    body: JSON.stringify({ ...input, forceRegenerate: true }),
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(
      errBody.error ?? `AI service returned ${response.status}`,
    );
  }

  const data = (await response.json()) as {
    url: string;
    description: string | null;
  };

  if (!data.url) {
    throw new Error("AI service returned an empty URL.");
  }

  return data;
}
