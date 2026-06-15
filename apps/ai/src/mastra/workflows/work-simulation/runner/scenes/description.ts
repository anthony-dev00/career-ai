import type { WorkSimulationWriter } from "../../../../lib/work-simulation/runtime";
import type { DescriptionSceneDraft } from "../../../../lib/work-simulation/generation/agent-schemas";
import type { SimulationGenerationState } from "../../../../lib/work-simulation/types/session";

import { workSimulationLogger } from "../../../../logger";
import { createDescriptionSceneAgent } from "../../../../agents/work-simulation";
import { SOURCE_MODULES } from "@thorneai/cost-sink";

import { runStructuredAgent } from "../../../../lib/work-simulation/agent-runner";
import {
  descriptionSceneDraftSchema,
  rawDescriptionSceneDraftSchema,
} from "../../../../lib/work-simulation/generation/agent-schemas";
import { normalizeDescriptionSceneDraft } from "../../../../lib/work-simulation/generation/output-normalization";
import { buildDescriptionPrompt } from "../../../../lib/work-simulation/generation/scene-prompts";
import {
  refreshContextState,
  updateContextStatus,
} from "../../../../lib/work-simulation/persistence/job-state";
import { createDescriptionScene } from "../../../../lib/work-simulation/persistence/scene-repository";
import { createGenerationContext } from "../../../../lib/work-simulation/runtime-context";
import { buildDescriptionAgentTools } from "../../../../tools/work-simulation/agent-tools";
import type { TaskExecutionData, TaskWorkflowInputData } from "../types";
import {
  appendSceneToState,
  prefetchRoleContext,
  prefetchTaskImages,
  queuePersistedSceneQualityEvaluation,
} from "./shared";

function buildExistingDescriptionDraft(params: {
  task: SimulationGenerationState["tasks"][number];
  plannedTask: TaskExecutionData;
}) {
  const scene = params.task.scenes.find((entry) => entry.type === "DESCRIPTION");
  const markdown = scene?.descriptionDocument?.markdown ?? "";

  const fallbackGlossary = params.plannedTask.descriptionPlan.vocabulary.map(
    (term) => ({
      term,
      definition: `${term} means a key concept used in this task.`,
    }),
  );

  const fallbackQuestionBank =
    params.plannedTask.descriptionPlan.questionThemes.map((theme, index) => ({
      question: `How would you apply ${theme.toLowerCase()} in this task?`,
      purpose: `Check understanding for question theme ${index + 1}.`,
    }));

  if (fallbackQuestionBank.length < 4) {
    for (const [
      index,
      focusPoint,
    ] of params.plannedTask.descriptionPlan.focusPoints.entries()) {
      fallbackQuestionBank.push({
        question: `What is the best action for ${focusPoint.toLowerCase()}?`,
        purpose: `Reinforce focus point ${index + 1}.`,
      });
      if (fallbackQuestionBank.length >= 4) {
        break;
      }
    }
  }

  return descriptionSceneDraftSchema.parse({
    title:
      scene?.title ?? `${params.task.name ?? params.plannedTask.name} overview`,
    description:
      scene?.description ??
      params.task.description ??
      params.plannedTask.description,
    markdown,
    anchors: [
      ...params.plannedTask.descriptionPlan.focusPoints,
      ...params.plannedTask.descriptionPlan.vocabulary,
    ].slice(0, 12),
    imageQueriesUsed: params.plannedTask.retrieval.imageQueries.slice(0, 2),
    referenceFacts: params.plannedTask.descriptionPlan.referenceFacts,
    glossary: fallbackGlossary,
    questionBank: fallbackQuestionBank,
  });
}

export async function executeDescriptionStep(params: {
  input: TaskWorkflowInputData;
  taskExecution: TaskExecutionData;
  writer?: WorkSimulationWriter;
}) {
  workSimulationLogger.info("Entered description scene execution.", {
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
      `Task "${params.taskExecution.taskId}" was not found while generating description scene.`,
    );
  }

  const existingScene = task.scenes.find((scene) => scene.type === "DESCRIPTION");
  if (existingScene) {
    const descriptionDraft = buildExistingDescriptionDraft({
      task,
      plannedTask: params.taskExecution,
    });

    workSimulationLogger.info("Description scene execution completed.", {
      sessionId: params.input.sessionId,
      userId: params.input.userId,
      taskId: params.taskExecution.taskId,
      slot: params.taskExecution.slot,
      status: "existing",
    });

    return {
      generationPrompt: null,
      descriptionDraft,
      descriptionSceneId: existingScene.id,
      sceneStatus: {
        sceneType: "DESCRIPTION" as const,
        status: "existing" as const,
        sceneId: existingScene.id,
      },
    };
  }

  await updateContextStatus(
    context,
    "scenes",
    params.writer,
    `Generating description scene for ${params.taskExecution.name}...`,
  );

  const agent = createDescriptionSceneAgent(
    buildDescriptionAgentTools({
      cluster: params.input.cluster,
      role: params.input.role,
    }),
  );

  const prompt = buildDescriptionPrompt({
    cluster: params.input.cluster,
    role: params.input.role,
    session: params.input.plan.session,
    task: params.taskExecution,
    pdfContext: params.input.pdfContext,
  });

  prefetchTaskImages({
    sessionId: params.input.sessionId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    imageQueries: params.taskExecution.retrieval.imageQueries,
  });
  prefetchRoleContext({
    sessionId: params.input.sessionId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    cluster: params.input.cluster,
    role: params.input.role,
  });

  const rawDraft = await runStructuredAgent({
    agent,
    prompt,
    schema: rawDescriptionSceneDraftSchema,
    serviceName: "Description scene agent",
    tenantId: params.input.organizationId ?? undefined,
    userId: params.input.userId ?? undefined,
    promptTemplate: "work-simulation.scene.description",
    sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_DESCRIPTION_LLM,
  });

  const draft: DescriptionSceneDraft = normalizeDescriptionSceneDraft({
    raw: rawDraft,
    task: params.taskExecution,
  });

  const scene = await createDescriptionScene(params.taskExecution.taskId, {
    taskReference: null,
    taskId: null,
    sceneReference: null,
    title: draft.title,
    description: draft.description,
    markdown: draft.markdown,
  });

  const nextState = appendSceneToState({
    state: context.state,
    taskId: params.taskExecution.taskId,
    scene: {
      id: scene.id,
      taskId: scene.taskId,
      type: "DESCRIPTION",
      title: scene.title ?? null,
      description: scene.description ?? null,
      createdAt: scene.createdAt,
      updatedAt: scene.updatedAt,
      descriptionDocument: scene.descriptionDocument
        ? {
            id: scene.descriptionDocument.id,
            sceneId: scene.descriptionDocument.sceneId,
            createdAt: scene.descriptionDocument.createdAt,
            updatedAt: scene.descriptionDocument.updatedAt,
            markdown: scene.descriptionDocument.markdown ?? null,
          }
        : null,
    },
  });

  await refreshContextState(
    context,
    "scenes",
    params.writer,
    `Description scene created for ${params.taskExecution.name}.`,
    nextState,
  );

  queuePersistedSceneQualityEvaluation({
    input: params.input,
    taskExecution: params.taskExecution,
    sceneType: "DESCRIPTION",
    prompt,
    draft,
    sceneStatus: "created",
  });

  workSimulationLogger.info("Description scene execution completed.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    status: "created",
  });

  return {
    generationPrompt: prompt,
    descriptionDraft: draft,
    descriptionSceneId: scene.id,
    sceneStatus: {
      sceneType: "DESCRIPTION" as const,
      status: "created" as const,
      sceneId: scene.id,
    },
  };
}
