// Sentry must load before any other instrumented module.
import "../instrument";

import { Mastra } from "@mastra/core/mastra";
import { serve } from "@mastra/inngest";
import { Observability, MastraStorageExporter } from "@mastra/observability";

import { mastraAuth } from "./auth";
import { inngest } from "./inngest";
import { defaultMastraMemory } from "./memory";
import { mastraStorage } from "./storage";
import { mastraLogger } from "./logger";

const initStorageOnce = mastraStorage.init();
import {
  simulationContentQualityScorer,
  simulationMarkdocScorer,
  simulationSceneLengthScorer,
  simulationStructureScorer,
} from "./lib/work-simulation/evals";
import {
  workSimulationPlannerAgent,
  workSimulationDescriptionSceneAgent,
  workSimulationChoiceSceneAgent,
  workSimulationClassifySceneAgent,
  workSimulationInteractionSceneAgent,
  workSimulationTurnScorerAgent,
} from "./agents/work-simulation";
import {
  readyMadeWorkSimulationGeneratorWorkflow,
  READY_MADE_WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
} from "./workflows/ready-made-work-simulation";
import {
  workSimulationGeneratorWorkflow,
  WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
} from "./workflows/work-simulation";
import { workSimulationTaskWorkflow } from "./workflows/work-simulation/task-workflow";
import {
  curriculumAiEditorAgent,
  curriculumLessonWriterAgent,
  curriculumQuizWriterAgent,
} from "./agents/curriculum";
import {
  curriculumGeneratorWorkflow,
  CURRICULUM_GENERATOR_WORKFLOW_ID,
} from "./workflows/curriculum";
import { curriculumLessonWorkflow } from "./workflows/curriculum/lesson-workflow";
import { curriculumQuizWorkflow } from "./workflows/curriculum/quiz-workflow";
import { CURRICULUM_QUIZ_WORKFLOW_ID } from "./workflows/curriculum/constants";
import { cvAnalysisWorkflow, CV_WORKFLOW_ID } from "./workflows/cv";
import { speechCoachWorkflow, SPEECH_WORKFLOW_ID } from "./workflows/speech";
import {
  curriculumImagesMigratorWorkflow,
  curriculumDumperWorkflow,
  curriculumPublisherWorkflow,
  curriculumImageContentTypeFixerWorkflow,
} from "./workflows/dev";
import { speechCoachAgent, speechStructureAgent } from "./agents/speech";
import { cvSectionExtractorAgent, cvSectionAnalyzerAgent } from "./agents/cv";
import { scoreTurnFunction } from "./workflows/interaction-turn-scoring";
import { regenerateImageRoute } from "./routes/regenerate-image";
import { soundAnalyzeRoute } from "./routes/sound-analyze";
import { healthRoute, readyRoute } from "./routes/health";
import { getInngestSignatureDiagnostics } from "./inngest/signature-diagnostics";
import {
  verifyInternalSecret,
  assertInternalSecretConfigured,
} from "../middleware/internal-secret";

// Fail closed at boot. If INTERNAL_SECRET is unset (or too short) we refuse
// to register the Mastra instance — Mastra dev / production crashes before
// `serve()` binds, preventing an exposed unauthenticated surface from going
// live by accident. Runs once at module load.
assertInternalSecretConfigured();

const isProduction = process.env.NODE_ENV === "production";

if (isProduction && !process.env.INNGEST_SIGNING_KEY) {
  throw new Error(
    "INNGEST_SIGNING_KEY is required in production to verify Inngest requests.",
  );
}

const inngestRegisterOptions: {
  signingKey?: string;
  signingKeyFallback?: string;
  baseUrl?: string;
} = {};

if (process.env.INNGEST_SIGNING_KEY) {
  inngestRegisterOptions.signingKey = process.env.INNGEST_SIGNING_KEY;
}
if (process.env.INNGEST_SIGNING_KEY_FALLBACK) {
  inngestRegisterOptions.signingKeyFallback =
    process.env.INNGEST_SIGNING_KEY_FALLBACK;
}
if (process.env.INNGEST_BASE_URL) {
  inngestRegisterOptions.baseUrl = process.env.INNGEST_BASE_URL;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const workflowLookupAliases: Record<string, string> = {
  [READY_MADE_WORK_SIMULATION_GENERATOR_WORKFLOW_ID]:
    "readyMadeWorkSimulationGeneratorWorkflow",
  [WORK_SIMULATION_GENERATOR_WORKFLOW_ID]: "workSimulationGeneratorWorkflow",
  [CURRICULUM_GENERATOR_WORKFLOW_ID]: "curriculumGeneratorWorkflow",
  [CURRICULUM_QUIZ_WORKFLOW_ID]: "curriculumQuizWorkflow",
  [CV_WORKFLOW_ID]: "cvAnalysisWorkflow",
  [SPEECH_WORKFLOW_ID]: "speechCoachWorkflow",
};

const workflowLookupAliasesByKey = Object.fromEntries(
  Object.entries(workflowLookupAliases).map(([id, key]) => [key, id]),
) as Record<string, string>;

function resolveWorkflowLookupCandidates(workflowId: string) {
  const alias = workflowLookupAliases[workflowId];
  const reverseAlias = workflowLookupAliasesByKey[workflowId];

  return [workflowId, alias, reverseAlias].filter(
    (candidate, index, all): candidate is string =>
      typeof candidate === "string" &&
      candidate.length > 0 &&
      all.indexOf(candidate) === index,
  );
}

function resolveWorkflowForStart(mastra: Mastra, workflowId: string) {
  let lastError: unknown = null;

  for (const candidate of resolveWorkflowLookupCandidates(workflowId)) {
    try {
      return mastra.getWorkflow(candidate as never);
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }

  throw new Error(`Workflow with ID ${workflowId} not found`);
}

export const mastra = new Mastra({
  storage: mastraStorage,
  agents: {
    workSimulationPlannerAgent,
    workSimulationDescriptionSceneAgent,
    workSimulationChoiceSceneAgent,
    workSimulationClassifySceneAgent,
    workSimulationInteractionSceneAgent,
    workSimulationTurnScorerAgent,
    curriculumLessonWriterAgent,
    curriculumQuizWriterAgent,
    curriculumAiEditorAgent,
    speechCoachAgent,
    speechStructureAgent,
    cvSectionExtractorAgent,
    cvSectionAnalyzerAgent,
  },
  tools: {},
  scorers: {
    [simulationContentQualityScorer.id]: simulationContentQualityScorer,
    [simulationMarkdocScorer.id]: simulationMarkdocScorer,
    [simulationSceneLengthScorer.id]: simulationSceneLengthScorer,
    [simulationStructureScorer.id]: simulationStructureScorer,
  },
  memory: {
    default: defaultMastraMemory,
  },
  workflows: {
    readyMadeWorkSimulationGeneratorWorkflow,
    workSimulationGeneratorWorkflow,
    workSimulationTaskWorkflow,
    curriculumGeneratorWorkflow,
    curriculumLessonWorkflow,
    curriculumQuizWorkflow,
    cvAnalysisWorkflow,
    speechCoachWorkflow,

    // Dev workflows — one-off operational tooling. Pure (clients built at
    // runtime from input). Surfaced in Mastra/Inngest dashboard for visual
    // tracking.
    curriculumImagesMigratorWorkflow,
    curriculumDumperWorkflow,
    curriculumPublisherWorkflow,
    curriculumImageContentTypeFixerWorkflow,
  },
  logger: mastraLogger,
  // Mastra doesn't expose a global ai-sdk telemetry toggle. To get gen_ai.*
  // spans flowing through the LLMCostSpanProcessor (registered in
  // @thorneai/logger's createTracer), each agent.generate() call site sets
  // `experimental_telemetry: { isEnabled: true, metadata: { tenant_id, ... } }`
  // explicitly. See:
  //   - lib/work-simulation/agent-runner.ts (work-sim chokepoint)
  //   - workflows/curriculum/lesson-workflow.ts
  //   - workflows/curriculum/quiz-workflow.ts
  observability: new Observability({
    configs: {
      default: {
        serviceName: "ai",
        exporters: [new MastraStorageExporter()],
      },
    },
  }),
  server: {
    host: "0.0.0.0",
    timeout: Number(process.env.MASTRA_SERVER_TIMEOUT_MS || 15 * 60 * 1000),
    // Better Auth gates all built-in Mastra routes (/api/agents/*, /api/memory/*,
    // /api/workflows/*, etc.). Public exceptions (/api/inngest/*, /api/health)
    // are declared in mastraAuth. Custom apiRoutes below that are internal
    // service-to-service calls continue to use verifyInternalSecret() since
    // they are not accessed via user sessions.
    auth: mastraAuth,
    apiRoutes: [
      {
        path: "/api/inngest",
        method: "ALL",
        createHandler: async ({ mastra }) => {
          const handler = serve({
            mastra,
            inngest,
            functions: [scoreTurnFunction],
            registerOptions: inngestRegisterOptions as any,
          });

          return async (c) => {
            const response = await handler(c);

            if (response.status < 400) {
              return response;
            }

            const signatureHeader = c.req.header("x-inngest-signature");
            const diagnostics = getInngestSignatureDiagnostics(signatureHeader);
            let responseBody = "";

            try {
              responseBody = await response.clone().text();
            } catch {
              responseBody = "";
            }

            if (
              signatureHeader ||
              responseBody.includes("Signature has expired") ||
              responseBody.includes("Invalid signature")
            ) {
              mastraLogger.error("[inngest] request failed", {
                method: c.req.method,
                path: c.req.path,
                status: response.status,
                serverNow: new Date().toISOString(),
                signatureTimestamp: diagnostics?.timestampIso ?? null,
                signatureAgeMs: diagnostics?.ageMs ?? null,
                signatureExpiredAtReceive: diagnostics?.isExpired ?? null,
                responseBody,
              });
            }

            return response;
          };
        },
      },
      regenerateImageRoute,
      soundAnalyzeRoute,
      // Public uptime probes — no auth, no DB. Better Stack + LB targets.
      healthRoute,
      readyRoute,
      {
        path: "/api/workflows/:workflowId/start-async",
        method: "POST",
        middleware: verifyInternalSecret(),
        createHandler: async ({ mastra }) => {
          return async (c) => {
            const workflowId = c.req.param("workflowId");
            if (!workflowId) {
              return c.json({ error: "workflowId is required." }, 400);
            }

            let body: unknown;
            try {
              body = await c.req.json();
            } catch {
              return c.json({ error: "Invalid JSON body." }, 400);
            }

            if (!isObjectRecord(body) || !isObjectRecord(body.inputData)) {
              return c.json({ error: "inputData object is required." }, 400);
            }

            const runId =
              typeof body.runId === "string" && body.runId.length > 0
                ? body.runId
                : undefined;
            const resourceId =
              typeof body.resourceId === "string" && body.resourceId.length > 0
                ? body.resourceId
                : undefined;

            try {
              const workflow = resolveWorkflowForStart(mastra, workflowId);

              await initStorageOnce;

              const run = await workflow.createRun({
                runId,
                resourceId,
              });

              await run.startAsync({
                inputData: body.inputData,
              });

              return c.json(
                {
                  started: true,
                  workflowId,
                  runId: run.runId,
                },
                202,
              );
            } catch (error) {
              return c.json(
                {
                  error:
                    error instanceof Error ? error.message : "Unknown error.",
                },
                500,
              );
            }
          };
        },
      },
      {
        // POST /api/workflows/:workflowId/runs/:runId/retry
        // Restarts a failed workflow from a specific step using Mastra time-travel.
        // Body: { step?: string; inputData?: unknown }
        // - step: ID of the step to restart from. Omit to auto-detect the first failed step.
        // - inputData: optional override for that step's input.
        path: "/api/workflows/:workflowId/runs/:runId/retry",
        method: "POST",
        middleware: verifyInternalSecret(),
        createHandler: async ({ mastra }) => {
          return async (c) => {
            const workflowId = c.req.param("workflowId");
            const runId = c.req.param("runId");

            if (!workflowId || !runId) {
              return c.json({ error: "workflowId and runId are required." }, 400);
            }

            let body: unknown = {};
            try {
              body = await c.req.json();
            } catch {
              // empty body is fine — all fields are optional
            }

            const stepOverride =
              isObjectRecord(body) && typeof body.step === "string" && body.step.length > 0
                ? body.step
                : undefined;

            const inputDataOverride =
              isObjectRecord(body) && body.inputData !== undefined ? body.inputData : undefined;

            try {
              const workflow = resolveWorkflowForStart(mastra, workflowId);

              mastraStorage.init().catch((error) => {
                mastraLogger.error(
                  "Mastra storage init failed before time-travel retry; this may cause issues.",
                  { error },
                );
              });

              const run = await workflow.createRun({ runId });

                // The caller must provide the step ID to restart from.
              // Find this in the workflow failure logs (the onError callback logs failedSteps).
              const targetStep = stepOverride;

              if (!targetStep) {
                return c.json(
                  { error: "step is required. Pass the step ID of the failed step to restart from." },
                  422,
                );
              }

              const result = await run.timeTravel({
                step: targetStep,
                ...(inputDataOverride !== undefined ? { inputData: inputDataOverride } : {}),
              });

              mastraLogger.info("time-travel: retry initiated", {
                workflowId,
                runId,
                retriedFrom: targetStep,
                resultStatus: (result as { status?: string }).status,
              });

              return c.json(
                {
                  retriedFrom: targetStep,
                  runId,
                  status: (result as { status?: string }).status ?? "started",
                },
                202,
              );
            } catch (error) {
              mastraLogger.error("time-travel: retry failed", { workflowId, runId, error });
              return c.json(
                { error: error instanceof Error ? error.message : "Unknown error." },
                500,
              );
            }
          };
        },
      },
    ],
  },
  bundler: {
    externals: true,
  },
});
