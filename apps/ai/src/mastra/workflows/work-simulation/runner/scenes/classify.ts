import type { WorkSimulationWriter } from "../../../../lib/work-simulation/runtime";
import type { DescriptionSceneDraft } from "../../../../lib/work-simulation/generation/agent-schemas";

import { workSimulationLogger } from "../../../../logger";
import { createClassifySceneAgent } from "../../../../agents/work-simulation";
import { SOURCE_MODULES } from "@thorneai/cost-sink";

import { runStructuredAgent } from "../../../../lib/work-simulation/agent-runner";
import { rawClassifySceneDraftSchema } from "../../../../lib/work-simulation/generation/agent-schemas";
import { normalizeClassifySceneDraft } from "../../../../lib/work-simulation/generation/output-normalization";
import { buildClassifyPrompt } from "../../../../lib/work-simulation/generation/scene-prompts";
import {
  refreshContextState,
  updateContextStatus,
} from "../../../../lib/work-simulation/persistence/job-state";
import { createClassifyScene } from "../../../../lib/work-simulation/persistence/scene-repository";
import { createGenerationContext } from "../../../../lib/work-simulation/runtime-context";
import { buildClassifyAgentTools } from "../../../../tools/work-simulation/agent-tools";
import type {
  ClassifyGenerationResult,
  SceneStepResult,
  TaskExecutionData,
  TaskWorkflowInputData,
} from "../types";
import {
  appendSceneToState,
  prefetchTaskImages,
  queuePersistedSceneQualityEvaluation,
} from "./shared";

export async function generateClassifyStep(params: {
  input: TaskWorkflowInputData;
  taskExecution: TaskExecutionData;
  descriptionDraft: DescriptionSceneDraft;
  writer?: WorkSimulationWriter;
}): Promise<ClassifyGenerationResult> {
  workSimulationLogger.info("Entered classify scene generation branch.", {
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
      `Task "${params.taskExecution.taskId}" was not found while generating classify scene.`,
    );
  }

  const existingScene = task.scenes.find((scene) => scene.type === "CLASSIFY");
  if (existingScene) {
    workSimulationLogger.info("Classify scene generation branch completed.", {
      sessionId: params.input.sessionId,
      userId: params.input.userId,
      taskId: params.taskExecution.taskId,
      slot: params.taskExecution.slot,
      status: "existing",
    });

    return {
      sceneStatus: {
        sceneType: "CLASSIFY",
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
    `Generating classify scene for ${params.taskExecution.name}...`,
  );

  const agent = createClassifySceneAgent(buildClassifyAgentTools());
  const prompt = buildClassifyPrompt({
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
    schema: rawClassifySceneDraftSchema,
    serviceName: "Classify scene agent",
    tenantId: params.input.organizationId ?? undefined,
    userId: params.input.userId ?? undefined,
    promptTemplate: "work-simulation.scene.classify",
    sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_CLASSIFY_LLM,
  });

  const draft = normalizeClassifySceneDraft({
    raw: rawDraft,
    task: params.taskExecution,
    description: params.descriptionDraft,
  });

  workSimulationLogger.info("Classify scene generation branch completed.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    status: "pending",
  });

  return {
    sceneStatus: {
      sceneType: "CLASSIFY",
      status: "pending",
      sceneId: null,
    },
    generationPrompt: prompt,
    draft,
  };
}

export async function persistClassifyStep(params: {
  input: TaskWorkflowInputData;
  taskExecution: TaskExecutionData;
  generated: ClassifyGenerationResult;
  writer?: WorkSimulationWriter;
}): Promise<SceneStepResult> {
  workSimulationLogger.info("Entered classify scene persistence handler.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    generationStatus: params.generated.sceneStatus.status,
  });

  if (params.generated.sceneStatus.status === "existing") {
    workSimulationLogger.info("Classify scene persistence handler completed.", {
      sessionId: params.input.sessionId,
      userId: params.input.userId,
      taskId: params.taskExecution.taskId,
      slot: params.taskExecution.slot,
      status: "existing",
    });

    return {
      sceneType: "CLASSIFY",
      status: "existing",
      sceneId: params.generated.sceneStatus.sceneId,
    };
  }

  if (!params.generated.draft) {
    throw new Error(
      `Missing classify draft for task "${params.taskExecution.taskId}" during persistence.`,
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
      `Task "${params.taskExecution.taskId}" was not found while persisting classify scene.`,
    );
  }

  const existingScene = task.scenes.find((scene) => scene.type === "CLASSIFY");
  if (existingScene) {
    return {
      sceneType: "CLASSIFY",
      status: "existing",
      sceneId: existingScene.id,
    };
  }

  const scene = await createClassifyScene(params.taskExecution.taskId, {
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
      type: "CLASSIFY",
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
    `Classify scene created for ${params.taskExecution.name}.`,
    nextState,
  );

  queuePersistedSceneQualityEvaluation({
    input: params.input,
    taskExecution: params.taskExecution,
    sceneType: "CLASSIFY",
    prompt: params.generated.generationPrompt,
    draft: params.generated.draft,
    sceneStatus: "created",
  });

  workSimulationLogger.info("Classify scene persistence handler completed.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    status: "created",
  });

  return {
    sceneType: "CLASSIFY",
    status: "created",
    sceneId: scene.id,
  };
}

