import { init } from "@mastra/inngest";
import { z } from "zod";
import { prisma } from "@thorneai/db";

import { inngest } from "../../inngest";
import { speechWorkflowLogger } from "../../logger";
import { SPEECH_WORKFLOW_ID } from "./constants";
import { speechWorkflowInputSchema } from "./schemas";
import {
  fetchAudioStep,
  extractFeaturesStep,
  coachStep,
  structureStep,
  aggregateAndPersistStep,
  persistResultStep,
} from "./steps";
import { fetchSlideContentStep } from "./presentation";

const { createWorkflow } = init(inngest);

export const speechCoachWorkflow = createWorkflow({
  id: SPEECH_WORKFLOW_ID,
  inputSchema: speechWorkflowInputSchema,
  outputSchema: z.object({ sessionId: z.string() }),
  options: {
    onError: async ({ error, steps, runId, getInitData }) => {
      let sessionId: string | undefined;
      try {
        const initData = speechWorkflowInputSchema.safeParse(getInitData());
        sessionId = initData.success ? initData.data.sessionId : undefined;
      } catch {
        // getInitData may fail if workflow never started — log what we can
      }

      const failedSteps = Object.entries(steps ?? {})
        .filter(([, s]) => (s as { status?: string }).status === "failed")
        .map(([id]) => id);

      speechWorkflowLogger.error("Speech workflow failed", {
        runId,
        sessionId,
        failedSteps,
        error: error instanceof Error ? error.message : String(error),
      });

      if (sessionId) {
        await prisma.speechCoachSession
          .update({
            where: { id: sessionId },
            data: { started: false },
          })
          .catch((dbErr) =>
            speechWorkflowLogger.warn("onError: failed to update session status", {
              sessionId,
              err: dbErr,
            }),
          );
      }
    },
  },
})
  .then(fetchAudioStep)
  .then(fetchSlideContentStep)
  .then(extractFeaturesStep)
  .parallel([coachStep, structureStep])
  .then(aggregateAndPersistStep)
  .then(persistResultStep)
  .commit();

export { SPEECH_WORKFLOW_ID };
