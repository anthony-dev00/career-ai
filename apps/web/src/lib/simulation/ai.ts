import { MastraClient } from "@mastra/client-js";
import {
  READY_MADE_WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
  WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
  WorkSimulationGenerationRunResponseSchema,
  WorkSimulationGenerationStartSchema,
  type WorkSimulationGenerationRunResponse,
  type WorkSimulationGenerationStart,
  type ReadyMadeWorkSimulationWorkflowStart,
  type WorkSimulationWorkflowStart,
} from "@thorneai/types/simulations";

import { logger } from "@/lib/logger";
import { findReusableSessionWorkflowRunAccess } from "@/lib/simulation/workflow-access";

function resolveMastraBaseUrl() {
  return process.env.AI_SERVER_URL ?? process.env.MASTRA_BASE_URL ?? null;
}

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

function resolveWorkflowId(target: WorkSimulationGenerationStart["target"]) {
  return target === "READY_MADE_TEMPLATE"
    ? READY_MADE_WORK_SIMULATION_GENERATOR_WORKFLOW_ID
    : WORK_SIMULATION_GENERATOR_WORKFLOW_ID;
}

function createMastraClient(baseUrl: string) {
  return new MastraClient({
    baseUrl: normalizeBaseUrl(baseUrl),
    apiPrefix: "/api",
  });
}

export async function cancelSimulationWorkflowRun(params: {
  workflowId: string;
  runId: string;
}) {
  const baseUrl = resolveMastraBaseUrl();
  if (!baseUrl) {
    return {
      cancelled: false,
      error: "AI_SERVER_URL/MASTRA_BASE_URL not set.",
    };
  }

  try {
    const client = createMastraClient(baseUrl);
    const workflow = client.getWorkflow(params.workflowId);
    const run = await workflow.createRun({ runId: params.runId });
    await run.cancel();
    return { cancelled: true as const, error: null };
  } catch (error) {
    return {
      cancelled: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

type WorkflowRunHandle = {
  runId: string;
};

async function createWorkflowRun(params: {
  client: MastraClient;
  workflowId: string;
  resourceId?: string;
}) {
  try {
    const workflow = params.client.getWorkflow(params.workflowId);
    const run = await workflow.createRun(
      params.resourceId ? { resourceId: params.resourceId } : undefined,
    );
    return {
      runId: run.runId,
    } satisfies WorkflowRunHandle;
  } catch (error) {
    logger.warn({
      workflowId: params.workflowId,
      error: error instanceof Error ? error.message : String(error),
    }, "[work-simulation] Failed to create workflow run");
    return null;
  }
}

function resolveWorkflowResourceId(inputData: WorkSimulationGenerationStart) {
  if (inputData.target === "SESSION") {
    return inputData.sessionId ?? undefined;
  }

  if (!inputData.cluster || !inputData.role) {
    return undefined;
  }

  return `${inputData.cluster}:${inputData.role}:${inputData.variantIndex ?? 1}`;
}

function buildWorkflowRunResponse(params: {
  inputData: WorkSimulationGenerationStart;
  workflowId: string;
  runId: string;
  userId?: string | null;
  organizationId?: string | null;
}) {
  return WorkSimulationGenerationRunResponseSchema.parse({
    triggered: true,
    run: {
      workflowId: params.workflowId,
      runId: params.runId,
      target: params.inputData.target,
      sessionId: params.inputData.sessionId ?? null,
      cluster: params.inputData.cluster ?? null,
      role: params.inputData.role ?? null,
      variantIndex:
        params.inputData.target === "READY_MADE_TEMPLATE"
          ? null
          : (params.inputData.variantIndex ?? null),
      userId: params.userId ?? params.inputData.userId ?? null,
      organizationId:
        params.organizationId ?? params.inputData.organizationId ?? null,
      ownershipScope: params.inputData.ownershipScope,
      visibilityScope: params.inputData.visibilityScope,
    },
  });
}

async function reuseActiveSessionWorkflowRun(params: {
  inputData: WorkSimulationGenerationStart;
  workflowId: string;
}) {
  if (params.inputData.target !== "SESSION" || !params.inputData.sessionId) {
    return null;
  }

  const runAccess = await findReusableSessionWorkflowRunAccess({
    sessionId: params.inputData.sessionId,
    workflowId: params.workflowId,
  });

  if (!runAccess) {
    return null;
  }

  logger.info({
    workflowId: params.workflowId,
    runId: runAccess.runId,
    sessionId: params.inputData.sessionId,
  }, "[work-simulation] Reusing active workflow run");

  return buildWorkflowRunResponse({
    inputData: params.inputData,
    workflowId: params.workflowId,
    runId: runAccess.runId,
    userId: runAccess.userId ?? undefined,
    organizationId: runAccess.organizationId ?? undefined,
  });
}

async function startWorkflowRun(params: {
  baseUrl: string;
  workflowId: string;
  run: WorkflowRunHandle;
  inputData: WorkSimulationGenerationStart;
  resourceId?: string;
}) {
  const endpoint = `${normalizeBaseUrl(params.baseUrl)}/api/workflows/${encodeURIComponent(
    params.workflowId,
  )}/start-async`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        // Shared secret with apps/ai — internal calls must carry it.
        "x-internal-secret": process.env.INTERNAL_SECRET ?? "",
      },
      body: JSON.stringify({
        runId: params.run.runId,
        resourceId: params.resourceId ?? null,
        inputData: params.inputData as Record<string, unknown>,
      }),
    });

    if (!response.ok) {
      const responseText = await response.text();
      logger.warn({
        workflowId: params.workflowId,
        runId: params.run.runId,
        status: response.status,
        body: responseText,
      }, "[work-simulation] Async workflow start endpoint failed");
      return false;
    }

    return true;
  } catch (error) {
      logger.warn({
        workflowId: params.workflowId,
        runId: params.run.runId,
        error: error instanceof Error ? error.message : String(error),
      }, "[work-simulation] Failed to start workflow run");
    return false;
  }
}

export async function triggerSimulationGenerationWorkflow(
  payload: WorkSimulationGenerationStart,
): Promise<WorkSimulationGenerationRunResponse> {
  const parsedPayload = WorkSimulationGenerationStartSchema.safeParse(payload);

  if (!parsedPayload.success) {
    logger.warn({ issues: parsedPayload.error.flatten() }, "[work-simulation] Invalid workflow trigger payload");
    return {
      triggered: false,
      run: null,
    };
  }

  const baseUrl = resolveMastraBaseUrl();
  if (!baseUrl) {
    logger.warn("[work-simulation] AI_SERVER_URL/MASTRA_BASE_URL not set; skipping workflow trigger");
    return {
      triggered: false,
      run: null,
    };
  }

  const inputData = parsedPayload.data;
  const workflowId = resolveWorkflowId(inputData.target);
  const client = createMastraClient(baseUrl);

  try {
    const reusableRun = await reuseActiveSessionWorkflowRun({
      inputData,
      workflowId,
    });
    if (reusableRun) {
      return reusableRun;
    }

    const run = await createWorkflowRun({
      client,
      workflowId,
      resourceId: resolveWorkflowResourceId(inputData),
    });
    if (!run) {
      return {
        triggered: false,
        run: null,
      };
    }

    const started = await startWorkflowRun({
      baseUrl,
      workflowId,
      run,
      inputData,
      resourceId: resolveWorkflowResourceId(inputData),
    });

    if (!started) {
      return {
        triggered: false,
        run: null,
      };
    }

    return buildWorkflowRunResponse({
      inputData,
      workflowId,
      runId: run.runId,
    });
  } catch (error) {
    logger.error({ error: String(error) }, "[work-simulation] Workflow trigger error");
    return {
      triggered: false,
      run: null,
    };
  }
}

export async function triggerWorkSimulationWorkflow(
  payload: WorkSimulationWorkflowStart,
) {
  return triggerSimulationGenerationWorkflow({
    ...payload,
    target: "SESSION",
  });
}

export async function triggerReadyMadeWorkSimulationWorkflow(
  payload: ReadyMadeWorkSimulationWorkflowStart,
) {
  return triggerSimulationGenerationWorkflow({
    ...payload,
    target: "READY_MADE_TEMPLATE",
  });
}
