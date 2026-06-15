import { init } from "@mastra/inngest";
import { z } from "zod";

import { inngest } from "../../inngest";
import { speechWorkflowLogger } from "../../logger";
import { slideSchema } from "./schemas";
import { audioStepOutputSchema } from "./steps";
import { writeSpeechProgress } from "./streaming";

const { createStep } = init(inngest);

const slideContentOutputSchema = audioStepOutputSchema.extend({
  slideContent: z.array(slideSchema).nullable().optional(),
});

export const fetchSlideContentStep = createStep({
  id: "fetch-slide-content",
  retries: 2,
  inputSchema: audioStepOutputSchema,
  outputSchema: slideContentOutputSchema,
  execute: async ({ inputData, writer }) => {
    if (!inputData.slideFileKey) {
      return { ...inputData, slideContent: null };
    }

    try {
      await writeSpeechProgress(writer, "fetching_slides", 18, "Parsing slide deck…");

      const serviceUrl = process.env.SERVICE_INTERNAL_URL ?? "http://localhost:8000";
      const url = `${serviceUrl}/speech/internal/extract-slide-text?file_key=${encodeURIComponent(inputData.slideFileKey)}&session_id=${encodeURIComponent(inputData.sessionId)}`;

      const res = await fetch(url, {
        headers: { "x-internal-secret": process.env.INTERNAL_SECRET ?? "" },
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        speechWorkflowLogger.warn("fetch-slide-content: extraction failed, continuing without slides", {
          sessionId: inputData.sessionId,
          status: res.status,
          body: body.slice(0, 200),
        });
        return { ...inputData, slideContent: null };
      }

      const data = (await res.json()) as { slides: unknown[] };
      const parsed = z.array(slideSchema).safeParse(data.slides);
      const slideContent = parsed.success ? parsed.data : null;

      speechWorkflowLogger.info("fetch-slide-content: done", {
        sessionId: inputData.sessionId,
        slideCount: slideContent?.length ?? 0,
      });

      await writeSpeechProgress(writer, "fetching_slides", 19, "Slides parsed");
      return { ...inputData, slideContent };
    } catch (err) {
      speechWorkflowLogger.warn("fetch-slide-content: error, continuing without slides", {
        sessionId: inputData.sessionId,
        err,
      });
      return { ...inputData, slideContent: null };
    }
  },
});
