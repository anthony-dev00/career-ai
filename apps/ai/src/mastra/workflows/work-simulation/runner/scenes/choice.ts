import type { WorkSimulationWriter } from "../../../../lib/work-simulation/runtime";
import type { DescriptionSceneDraft } from "../../../../lib/work-simulation/generation/agent-schemas";

import { workSimulationLogger } from "../../../../logger";
import { createChoiceSceneAgent } from "../../../../agents/work-simulation";
import { SOURCE_MODULES } from "@thorneai/cost-sink";

import { runStructuredAgent } from "../../../../lib/work-simulation/agent-runner";
import { rawChoiceSceneDraftSchema } from "../../../../lib/work-simulation/generation/agent-schemas";
import { normalizeChoiceSceneDraft } from "../../../../lib/work-simulation/generation/output-normalization";
import { buildChoicePrompt } from "../../../../lib/work-simulation/generation/scene-prompts";
import {
  refreshContextState,
  updateContextStatus,
} from "../../../../lib/work-simulation/persistence/job-state";
import { createChoiceScene } from "../../../../lib/work-simulation/persistence/scene-repository";
import { createGenerationContext } from "../../../../lib/work-simulation/runtime-context";
import { buildChoiceAgentTools } from "../../../../tools/work-simulation/agent-tools";
import type {
  ChoiceGenerationResult,
  SceneStepResult,
  TaskExecutionData,
  TaskWorkflowInputData,
} from "../types";
import {
  appendSceneToState,
  prefetchTaskImages,
  queuePersistedSceneQualityEvaluation,
} from "./shared";

export async function generateChoiceStep(params: {
  input: TaskWorkflowInputData;
  taskExecution: TaskExecutionData;
  descriptionDraft: DescriptionSceneDraft;
  writer?: WorkSimulationWriter;
}): Promise<ChoiceGenerationResult> {
  workSimulationLogger.info("Entered choice scene generation branch.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
  });

  const context = await createGenerationContext({
    input: params.input,
    pdfContext: params.input.pdfContext,
  });

  const task = context.state.tasks.find(
    (entry) => entry.id === params.taskExecution.taskId,
  );
  if (!task) {
    throw new Error(
      `Task "${params.taskExecution.taskId}" was not found while generating choice scene.`,
    );
  }

  const existingScene = task.scenes.find((scene) => scene.type === "CHOICE");
  if (existingScene) {
    workSimulationLogger.info("Choice scene generation branch completed.", {
      sessionId: params.input.sessionId,
      userId: params.input.userId,
      taskId: params.taskExecution.taskId,
      slot: params.taskExecution.slot,
      status: "existing",
    });

    return {
      sceneStatus: {
        sceneType: "CHOICE",
        status: "existing",
        sceneId: existingScene.id,
      },
      generationPrompt: null,
      draft: null,
    };
  }

  await updateContextStatus(
    context,
    "scenes",
    params.writer,
    `Generating choice scene for ${params.taskExecution.name}...`,
  );

  const agent = createChoiceSceneAgent(buildChoiceAgentTools());
  const prompt = buildChoicePrompt({
    cluster: params.input.cluster,
    role: params.input.role,
    session: params.input.plan.session,
    task: params.taskExecution,
    description: params.descriptionDraft,
  });

  prefetchTaskImages({
    sessionId: params.input.sessionId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    imageQueries: params.taskExecution.retrieval.imageQueries,
  });

  const rawDraft = await runStructuredAgent({
    agent,
    prompt,
    schema: rawChoiceSceneDraftSchema,
    serviceName: "Choice scene agent",
    tenantId: params.input.organizationId ?? undefined,
    userId: params.input.userId ?? undefined,
    promptTemplate: "work-simulation.scene.choice",
    sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_CHOICE_LLM,
  });

  const draft = normalizeChoiceSceneDraft({
    raw: rawDraft,
    task: params.taskExecution,
    description: params.descriptionDraft,
  });

  workSimulationLogger.info("Choice scene generation branch completed.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    status: "pending",
  });

  return {
    sceneStatus: {
      sceneType: "CHOICE",
      status: "pending",
      sceneId: null,
    },
    generationPrompt: prompt,
    draft,
  };
}

export async function persistChoiceStep(params: {
  input: TaskWorkflowInputData;
  taskExecution: TaskExecutionData;
  generated: ChoiceGenerationResult;
  writer?: WorkSimulationWriter;
}): Promise<SceneStepResult> {
  workSimulationLogger.info("Entered choice scene persistence handler.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    generationStatus: params.generated.sceneStatus.status,
  });

  if (params.generated.sceneStatus.status === "existing") {
    workSimulationLogger.info("Choice scene persistence handler completed.", {
      sessionId: params.input.sessionId,
      userId: params.input.userId,
      taskId: params.taskExecution.taskId,
      slot: params.taskExecution.slot,
      status: "existing",
    });

    return {
      sceneType: "CHOICE",
      status: "existing",
      sceneId: params.generated.sceneStatus.sceneId,
    };
  }

  if (!params.generated.draft) {
    throw new Error(
      `Missing choice draft for task "${params.taskExecution.taskId}" during persistence.`,
    );
  }

  const context = await createGenerationContext({
    input: params.input,
    pdfContext: params.input.pdfContext,
  });

  const task = context.state.tasks.find(
    (entry) => entry.id === params.taskExecution.taskId,
  );
  if (!task) {
    throw new Error(
      `Task "${params.taskExecution.taskId}" was not found while persisting choice scene.`,
    );
  }

  const existingScene = task.scenes.find((scene) => scene.type === "CHOICE");
  if (existingScene) {
    return {
      sceneType: "CHOICE",
      status: "existing",
      sceneId: existingScene.id,
    };
  }

  const scene = await createChoiceScene(params.taskExecution.taskId, {
    taskReference: null,
    taskId: null,
    sceneReference: null,
    title: params.generated.draft.title,
    description: params.generated.draft.description,
    content: params.generated.draft.content,
  });

  const nextState = appendSceneToState({
    state: context.state,
    taskId: params.taskExecution.taskId,
    scene: {
      id: scene.id,
      taskId: scene.taskId,
      type: "CHOICE",
      title: scene.title ?? null,
      description: scene.description ?? null,
      createdAt: scene.createdAt,
      updatedAt: scene.updatedAt,
    },
  });

  await refreshContextState(
    context,
    "scenes",
    params.writer,
    `Choice scene created for ${params.taskExecution.name}.`,
    nextState,
  );

  queuePersistedSceneQualityEvaluation({
    input: params.input,
    taskExecution: params.taskExecution,
    sceneType: "CHOICE",
    prompt: params.generated.generationPrompt,
    draft: params.generated.draft,
    sceneStatus: "created",
  });

  workSimulationLogger.info("Choice scene persistence handler completed.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    status: "created",
  });

  return {
    sceneType: "CHOICE",
    status: "created",
    sceneId: scene.id,
  };
}

