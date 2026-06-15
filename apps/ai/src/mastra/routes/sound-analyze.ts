import { z } from "zod";

import { speechWorkflowLogger } from "../logger";
import { consumeCredits } from "../lib/credits/billing";
import { runCoach } from "../workflows/speech/coach";
import { runStructure } from "../workflows/speech/structure";
import { featuresPayloadSchema } from "../workflows/speech/schemas";
import { buildEnhancedScorecard } from "../workflows/speech/scorecard";

const requestSchema = z.object({
  transcript: z.string(),
  words: z.array(z.record(z.unknown())).optional().default([]),
  features: z.record(z.unknown()),
  preferences: z.record(z.unknown()).optional().default({}),
  userId: z.string().optional(),
  organizationId: z.string().nullable().optional(),
});

type HandlerContext = {
  req: { json: () => Promise<unknown>; header: (name: string) => string | undefined };
  json: (body: unknown, status?: number) => unknown;
};

export const soundAnalyzeRoute = {
  path: "/api/sound/analyze-llm",
  method: "POST" as const,
  createHandler: async () => {
    return async (c: HandlerContext) => {
      const secret = process.env.INTERNAL_SECRET;
      if (secret && c.req.header("x-internal-secret") !== secret) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      let rawBody: unknown;
      try {
        rawBody = await c.req.json();
      } catch {
        return c.json({ error: "Invalid JSON body." }, 400);
      }

      const parsed = requestSchema.safeParse(rawBody);
      if (!parsed.success) {
        return c.json({ error: "Invalid request.", details: parsed.error.flatten() }, 400);
      }

      const { transcript, words, features: rawFeatures, preferences, userId, organizationId } = parsed.data;

      const featuresResult = featuresPayloadSchema.safeParse(rawFeatures);
      if (!featuresResult.success) {
        return c.json({ error: "Invalid features payload.", details: featuresResult.error.flatten() }, 400);
      }
      const features = featuresResult.data;

      const normalizedWords = words.map((w) => ({
        word: String(w.word ?? ""),
        start: Number(w.start ?? 0),
        end: Number(w.end ?? 0),
        confidence: w.confidence != null ? Number(w.confidence) : undefined,
        punctuated_word: w.punctuated_word != null ? String(w.punctuated_word) : undefined,
      }));

      const [coachReport, structureResponse] = await Promise.all([
        runCoach(transcript, normalizedWords, features, preferences).catch((err) => {
          speechWorkflowLogger.warn("[soundAnalyzeRoute] coachStep failed", { err });
          return null;
        }),
        runStructure(transcript, normalizedWords, features.long_pauses).catch((err) => {
          speechWorkflowLogger.warn("[soundAnalyzeRoute] structureStep failed", { err });
          return null;
        }),
      ]);

      if (userId) {
        consumeCredits({
          userId,
          organizationId: organizationId ?? null,
          feature: "speech_session",
          description: "Sound analysis completed",
          allowWhenOverdrawn: true,
        }).catch((err) => {
          speechWorkflowLogger.warn("[soundAnalyzeRoute] billing failed (non-fatal)", { err });
        });
      }

      const scorecard = buildEnhancedScorecard(
        normalizedWords as Array<Record<string, unknown>>,
        features,
        null,
        coachReport,
      );

      return c.json({ coach: coachReport, structure: structureResponse, scorecard }, 200);
    };
  },
};
