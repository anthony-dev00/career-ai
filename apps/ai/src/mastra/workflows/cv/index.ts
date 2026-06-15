import { init } from "@mastra/inngest";
import { prisma } from "@thorneai/db";

import { inngest } from "../../inngest";
import { cvWorkflowLogger } from "../../logger";
import { CV_WORKFLOW_ID } from "./constants";
import { cvWorkflowInputSchema } from "@thorneai/types/cv/schemas";
import {
  fetchAndExtractPdfStep,
  extractSectionsStep,
  analyzeContactStep,
  analyzeSummaryStep,
  analyzeExperienceStep,
  analyzeEducationStep,
  analyzeSkillsStep,
  analyzeProjectsStep,
  analyzeCertificationsStep,
  analyzeAchievementsStep,
  analyzeLanguagesStep,
  analyzePublicationsStep,
  analyzeVolunteerStep,
  analyzeReferencesStep,
  aggregateAndPersistStep,
  persistResultStep,
} from "./steps";
import { z } from "zod";

const { createWorkflow } = init(inngest);

export const cvAnalysisWorkflow = createWorkflow({
  id: CV_WORKFLOW_ID,
  inputSchema: cvWorkflowInputSchema,
  outputSchema: z.object({
    sessionId: z.string(),
    overallScore: z.number(),
  }),
  options: {
    onError: async ({ error, steps, runId, getInitData }) => {
      let sessionId: string | undefined;
      try {
        const initData = cvWorkflowInputSchema.safeParse(getInitData());
        sessionId = initData.success ? initData.data.sessionId : undefined;
      } catch {
        // getInitData may fail if workflow never started
      }

      const failedSteps = Object.entries(steps ?? {})
        .filter(([, s]) => (s as { status?: string }).status === "failed")
        .map(([id]) => id);

      cvWorkflowLogger.error("CV workflow failed", {
        runId,
        sessionId,
        failedSteps,
        error: error instanceof Error ? error.message : String(error),
      });

      if (sessionId) {
        await prisma.cVAnalysisSession
          .update({
            where: { id: sessionId },
            data: { status: "error" },
          })
          .catch((dbErr) =>
            cvWorkflowLogger.warn("onError: failed to update session status", {
              sessionId,
              err: dbErr,
            }),
          );
      }
    },
  },
})
  .then(fetchAndExtractPdfStep)
  .then(extractSectionsStep)
  .parallel([
    analyzeContactStep,
    analyzeSummaryStep,
    analyzeExperienceStep,
    analyzeEducationStep,
    analyzeSkillsStep,
    analyzeProjectsStep,
    analyzeCertificationsStep,
    analyzeAchievementsStep,
    analyzeLanguagesStep,
    analyzePublicationsStep,
    analyzeVolunteerStep,
    analyzeReferencesStep,
  ])
  // .parallel produces a mapped key type ({ [k: `analyze-${string}`]: ... })
  // while aggregateAndPersistStep declares literal keys; structurally
  // identical, but TS won't unify template-literal vs literal keys.
  // Cast both `.then()`s — the `as never` cascade upstream forces the next
  // step's input slot to `unknown` regardless of the step's actual schema.
  .then(aggregateAndPersistStep as never)
  .then(persistResultStep as never)
  .commit();

export { CV_WORKFLOW_ID };
