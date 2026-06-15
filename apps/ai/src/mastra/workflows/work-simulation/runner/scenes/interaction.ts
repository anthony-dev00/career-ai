import type { WorkSimulationWriter } from "../../../../lib/work-simulation/runtime";
import type { DescriptionSceneDraft } from "../../../../lib/work-simulation/generation/agent-schemas";

import { workSimulationLogger } from "../../../../logger";
import { createInteractionSceneAgent } from "../../../../agents/work-simulation";
import { SOURCE_MODULES } from "@thorneai/cost-sink";

import { runStructuredAgent } from "../../../../lib/work-simulation/agent-runner";
import { rawInteractionSceneDraftSchema } from "../../../../lib/work-simulation/generation/agent-schemas";
import {
  getDefaultInteractionLimits,
  normalizeInteractionContent,
} from "../../../../lib/work-simulation/generation/interaction-content";
import { normalizeInteractionSceneDraft } from "../../../../lib/work-simulation/generation/output-normalization";
import { buildInteractionPrompt } from "../../../../lib/work-simulation/generation/scene-prompts";
import {
  refreshContextState,
  updateContextStatus,
} from "../../../../lib/work-simulation/persistence/job-state";
import { createInteractionScene } from "../../../../lib/work-simulation/persistence/scene-repository";
import { createGenerationContext } from "../../../../lib/work-simulation/runtime-context";
import { selectVoiceForPersona } from "../../../../lib/work-simulation/search/voices";
import { InteractionSceneContentSchema } from "../../../../lib/work-simulation/types/tasks";
import { buildInteractionAgentTools } from "../../../../tools/work-simulation/agent-tools";
import type {
  InteractionGenerationResult,
  SceneStepResult,
  TaskExecutionData,
  TaskWorkflowInputData,
} from "../types";
import {
  appendSceneToState,
  prefetchRoleContext,
  prefetchVoiceCatalog,
  queuePersistedSceneQualityEvaluation,
} from "./shared";

export async function generateInteractionStep(params: {
  input: TaskWorkflowInputData;
  taskExecution: TaskExecutionData;
  descriptionDraft: DescriptionSceneDraft;
  writer?: WorkSimulationWriter;
}): Promise<InteractionGenerationResult> {
  workSimulationLogger.info("Entered interaction scene generation branch.", {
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
      `Task "${params.taskExecution.taskId}" was not found while generating interaction scene.`,
    );
  }

  const existingScene = task.scenes.find(
    (scene) => scene.type === "INTERACTION",
  );
  if (existingScene) {
    workSimulationLogger.info("Interaction scene generation branch completed.", {
      sessionId: params.input.sessionId,
      userId: params.input.userId,
      taskId: params.taskExecution.taskId,
      slot: params.taskExecution.slot,
      status: "existing",
    });

    return {
      sceneStatus: {
        sceneType: "INTERACTION",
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
    `Generating interaction scene for ${params.taskExecution.name}...`,
  );

  const agent = createInteractionSceneAgent(
    buildInteractionAgentTools({
      cluster: params.input.cluster,
      role: params.input.role,
    }),
  );

  const prompt = buildInteractionPrompt({
    cluster: params.input.cluster,
    role: params.input.role,
    session: params.input.plan.session,
    task: params.taskExecution,
    description: params.descriptionDraft,
    pdfContext: params.input.pdfContext,
  });

  prefetchVoiceCatalog({
    sessionId: params.input.sessionId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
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
    schema: rawInteractionSceneDraftSchema,
    serviceName: "Interaction scene agent",
    tenantId: params.input.organizationId ?? undefined,
    userId: params.input.userId ?? undefined,
    promptTemplate: "work-simulation.scene.interaction",
    sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_LLM,
  });

  const draft = normalizeInteractionSceneDraft({
    raw: rawDraft,
    task: params.taskExecution,
  });

  let resolvedContent = InteractionSceneContentSchema.parse(draft.content);
  if (!resolvedContent.persona.voice?.voiceId) {
    const selectedVoice = await selectVoiceForPersona(null);
    resolvedContent = {
      ...resolvedContent,
      persona: {
        ...resolvedContent.persona,
        voice: {
          voiceId: selectedVoice.voiceId,
          modelId: selectedVoice.modelId,
          cadence: null,
          energy: null,
        },
      },
    };
  }

  const normalizedInput = {
    ...resolvedContent,
    persona: {
      ...resolvedContent.persona,
      role:
        resolvedContent.persona.role ??
        params.input.role ??
        params.taskExecution.name,
      style: resolvedContent.persona.style ?? "",
      voice: {
        voiceId: resolvedContent.persona.voice?.voiceId ?? "",
        modelId: resolvedContent.persona.voice?.modelId ?? "",
        cadence: resolvedContent.persona.voice?.cadence ?? "",
        energy: resolvedContent.persona.voice?.energy ?? "",
      },
    },
    briefing: {
      ...resolvedContent.briefing,
      summary: resolvedContent.briefing.summary ?? "",
      setting: resolvedContent.briefing.setting ?? "",
    },
    objectives: resolvedContent.objectives.map((objective, index) => ({
      id: objective.id ?? `objective-${index + 1}`,
      label: objective.label,
      description: objective.description ?? "",
      completionSignal: objective.completionSignal ?? objective.label,
    })),
    rubric: resolvedContent.rubric.map((item, index) => ({
      id: item.id ?? `${item.key}-${index + 1}`,
      key: item.key,
      name: item.key,
      label: item.key,
      weight: item.weight,
      description: item.description,
    })),
    readingLevel: resolvedContent.readingLevel ?? "",
    difficulty: resolvedContent.difficulty ?? "",
  };

  const normalizedContent = InteractionSceneContentSchema.parse(
    normalizeInteractionContent(normalizedInput, getDefaultInteractionLimits()),
  );

  const interactionDraft = {
    ...draft,
    content: normalizedContent,
  };

  workSimulationLogger.info("Interaction scene generation branch completed.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    status: "pending",
  });

  return {
    sceneStatus: {
      sceneType: "INTERACTION",
      status: "pending",
      sceneId: null,
    },
    generationPrompt: prompt,
    draft: interactionDraft,
  };
}

export async function persistInteractionStep(params: {
  input: TaskWorkflowInputData;
  taskExecution: TaskExecutionData;
  generated: InteractionGenerationResult;
  writer?: WorkSimulationWriter;
}): Promise<SceneStepResult> {
  workSimulationLogger.info("Entered interaction scene persistence handler.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    generationStatus: params.generated.sceneStatus.status,
  });

  if (params.generated.sceneStatus.status === "existing") {
    workSimulationLogger.info("Interaction scene persistence handler completed.", {
      sessionId: params.input.sessionId,
      userId: params.input.userId,
      taskId: params.taskExecution.taskId,
      slot: params.taskExecution.slot,
      status: "existing",
    });

    return {
      sceneType: "INTERACTION",
      status: "existing",
      sceneId: params.generated.sceneStatus.sceneId,
    };
  }

  if (!params.generated.draft) {
    throw new Error(
      `Missing interaction draft for task "${params.taskExecution.taskId}" during persistence.`,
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
      `Task "${params.taskExecution.taskId}" was not found while persisting interaction scene.`,
    );
  }

  const existingScene = task.scenes.find(
    (scene) => scene.type === "INTERACTION",
  );
  if (existingScene) {
    return {
      sceneType: "INTERACTION",
      status: "existing",
      sceneId: existingScene.id,
    };
  }

  const scene = await createInteractionScene({
    taskId: params.taskExecution.taskId,
    title: params.generated.draft.title,
    description: params.generated.draft.description,
    content: params.generated.draft.content,
    cluster: params.input.cluster,
    role: params.input.role,
  });

  const nextState = appendSceneToState({
    state: context.state,
    taskId: params.taskExecution.taskId,
    scene: {
      id: scene.id,
      taskId: scene.taskId,
      type: "INTERACTION",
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
    `Interaction scene created for ${params.taskExecution.name}.`,
    nextState,
  );

  queuePersistedSceneQualityEvaluation({
    input: params.input,
    taskExecution: params.taskExecution,
    sceneType: "INTERACTION",
    prompt: params.generated.generationPrompt,
    draft: params.generated.draft,
    sceneStatus: "created",
  });

  workSimulationLogger.info("Interaction scene persistence handler completed.", {
    sessionId: params.input.sessionId,
    userId: params.input.userId,
    taskId: params.taskExecution.taskId,
    slot: params.taskExecution.slot,
    status: "created",
  });

  return {
    sceneType: "INTERACTION",
    status: "created",
    sceneId: scene.id,
  };
}

