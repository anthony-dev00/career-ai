import { CURRICULUM_GENERATOR_WORKFLOW_ID } from "./constants";

const AI_SERVICE_URL =
  process.env.AI_SERVICE_URL || "http://localhost:4111";

export interface CurriculumGenerationTriggerResult {
  workflowId: string;
  runId: string;
}

/**
 * Trigger the curriculum generation workflow on the AI service.
 * Returns the workflowId and runId for subscribing to progress.
 */
const RETRY_DELAYS = [1_000, 2_000, 4_000];

export async function triggerCurriculumGenerationWorkflow(params: {
  templateSlug: string;
  grade: number;
  unitOrders: number[];
  version?: number;
  familySlug: string;
  daysPerWeek: number;
  iddMode: boolean;
}): Promise<CurriculumGenerationTriggerResult> {
  const workflowId = CURRICULUM_GENERATOR_WORKFLOW_ID;
  const url = `${AI_SERVICE_URL}/api/workflows/${workflowId}/start-async`;
  const body = JSON.stringify({
    inputData: {
      templateSlug: params.templateSlug,
      grade: params.grade,
      unitOrders: params.unitOrders,
      familySlug: params.familySlug,
      daysPerWeek: params.daysPerWeek,
      iddMode: params.iddMode,
      // Bulk force-regen was retired; initial generation is always
      // skip-existing. Kept in the workflow schema as an internal
      // "overwrite disk artifact" switch but never exposed externally.
      force: false,
      ...(params.version != null ? { version: params.version } : {}),
    },
  });

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Shared secret with apps/ai — internal calls must carry it.
          "x-internal-secret": process.env.INTERNAL_SECRET || "",
        },
        body,
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        const message = (errBody as { error?: string }).error ?? response.statusText;
        // 4xx errors are not retryable (bad request, validation, etc.)
        if (response.status >= 400 && response.status < 500) {
          throw new Error(
            `Could not start lesson creation (${response.status}): ${message}`,
          );
        }
        // 5xx errors are retryable
        lastError = new Error(
          `AI service returned ${response.status}: ${message}`,
        );
      } else {
        const result = (await response.json()) as {
          workflowId: string;
          runId: string;
        };

        return {
          workflowId: result.workflowId,
          runId: result.runId,
        };
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("Could not start")) {
        throw err; // non-retryable 4xx
      }
      lastError = err instanceof Error
        ? err
        : new Error(String(err));
    }

    // Wait before retrying (skip delay on last attempt)
    if (attempt < RETRY_DELAYS.length) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS[attempt]));
    }
  }

  throw new Error(
    `Could not reach AI service after ${RETRY_DELAYS.length + 1} attempts: ${lastError?.message ?? "Unknown error"}`,
  );
}

// Re-export the workflow ID constant so the web app doesn't import from apps/ai
export { CURRICULUM_GENERATOR_WORKFLOW_ID };
