import type { SimulationGenerationState } from "../../../../lib/work-simulation/types/session";
import type {
  ChoiceSceneDraft,
  ClassifySceneDraft,
  DescriptionSceneDraft,
  InteractionSceneDraft,
} from "../../../../lib/work-simulation/generation/agent-schemas";

import { workSimulationLogger } from "../../../../logger";
import { queueSceneQualityEvaluation } from "../../../../lib/work-simulation/evals";
import { generateRoleContextPage } from "../../../../lib/work-simulation/search/role-context";
import { searchImages } from "../../../../lib/work-simulation/search/search-images";
import { listVoiceOptionsForTool } from "../../../../lib/work-simulation/search/voices";
import type {
  SceneDraft,
  SceneType,
  TaskExecutionData,
  TaskWorkflowInputData,
} from "../types";

type PersistedSceneInput = {
  id: string;
  taskId: string;
  type: SceneType;
  title: string | null;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  descriptionDocument?: {
    id: string;
    sceneId: string;
    createdAt: Date;
    updatedAt: Date;
    markdown: string | null;
  } | null;
};

function toSceneQualityOutput(sceneType: SceneType, draft: SceneDraft) {
  switch (sceneType) {
    case "DESCRIPTION": {
      const descriptionDraft = draft as DescriptionSceneDraft;
      return [
        descriptionDraft.title,
        descriptionDraft.description,
        descriptionDraft.markdown,
      ].join("\n");
    }
    case "CHOICE": {
      const choiceDraft = draft as ChoiceSceneDraft;
      return [
        choiceDraft.title,
        choiceDraft.description,
        ...choiceDraft.content.stages.map((stage) =>
          [stage.question, ...stage.options.map((option) => option.label)].join(
            "\n",
          ),
        ),
      ].join("\n");
    }
    case "CLASSIFY": {
      const classifyDraft = draft as ClassifySceneDraft;
      return [
        classifyDraft.title,
        classifyDraft.description,
        ...classifyDraft.content.bins.map((bin) => bin.name),
        ...classifyDraft.content.items.map((item) => item.name),
      ].join("\n");
    }
    case "INTERACTION": {
      const interactionDraft = draft as InteractionSceneDraft;
      return [
        interactionDraft.title,
        interactionDraft.description,
        interactionDraft.content.briefing.opening,
        interactionDraft.content.briefing.summary ?? "",
        interactionDraft.content.briefing.setting ?? "",
        ...interactionDraft.content.objectives.map(
          (objective) => objective.label,
        ),
      ].join("\n");
    }
  }
}

export function queuePersistedSceneQualityEvaluation(params: {
  input: TaskWorkflowInputData;
  taskExecution: TaskExecutionData;
  sceneType: SceneType;
  prompt: string | null;
  draft: SceneDraft | null;
  sceneStatus: "created" | "existing";
}) {
  if (params.sceneStatus !== "created" || !params.draft) {
    return;
  }

  queueSceneQualityEvaluation({
    sceneType: params.sceneType,
    prompt: params.prompt ?? "",
    outputText: toSceneQualityOutput(params.sceneType, params.draft),
    cluster: params.input.cluster,
    role: params.input.role,
    taskReference: params.taskExecution.reference,
    taskId: params.taskExecution.taskId,
    sessionId: params.input.sessionId,
  });
}

export function prefetchTaskImages(params: {
  sessionId: string;
  taskId: string;
  slot: number;
  imageQueries: string[];
}) {
  const queries = params.imageQueries
    .map((query) => query.trim())
    .filter((query) => query.length > 0)
    .slice(0, 4);

  for (const query of queries) {
    void searchImages(query, 3).catch((error) => {
      workSimulationLogger.debug("Best-effort prefetch failed.", {
        taskName: "searchImages",
        sessionId: params.sessionId,
        taskId: params.taskId,
        slot: params.slot,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }
}

export function prefetchRoleContext(params: {
  sessionId: string;
  taskId: string;
  slot: number;
  cluster: string | null;
  role: string | null;
}) {
  if (!params.cluster && !params.role) {
    return;
  }

  void generateRoleContextPage({
    cluster: params.cluster,
    role: params.role,
    topK: 5,
  }).catch((error) => {
    workSimulationLogger.debug("Best-effort prefetch failed.", {
      taskName: "generateRoleContextPage",
      sessionId: params.sessionId,
      taskId: params.taskId,
      slot: params.slot,
      error: error instanceof Error ? error.message : String(error),
    });
  });
}

export function prefetchVoiceCatalog(params: {
  sessionId: string;
  taskId: string;
  slot: number;
}) {
  void listVoiceOptionsForTool({ limit: 25 }).catch((error) => {
    workSimulationLogger.debug("Best-effort prefetch failed.", {
      taskName: "listVoiceOptionsForTool",
      sessionId: params.sessionId,
      taskId: params.taskId,
      slot: params.slot,
      error: error instanceof Error ? error.message : String(error),
    });
  });
}

export function appendSceneToState(params: {
  state: SimulationGenerationState;
  taskId: string;
  scene: PersistedSceneInput;
}) {
  const stateScene = {
    id: params.scene.id,
    taskId: params.scene.taskId,
    type: params.scene.type,
    title: params.scene.title,
    description: params.scene.description,
    createdAt: params.scene.createdAt.toISOString(),
    updatedAt: params.scene.updatedAt.toISOString(),
    choice: null,
    classify: null,
    interaction: null,
    descriptionDocument: params.scene.descriptionDocument
      ? {
          id: params.scene.descriptionDocument.id,
          sceneId: params.scene.descriptionDocument.sceneId,
          createdAt: params.scene.descriptionDocument.createdAt.toISOString(),
          updatedAt: params.scene.descriptionDocument.updatedAt.toISOString(),
          markdown: params.scene.descriptionDocument.markdown,
        }
      : null,
    progress: null,
  };

  return {
    ...params.state,
    tasks: params.state.tasks.map((task) => {
      if (task.id !== params.taskId) {
        return task;
      }

      if (task.scenes.some((scene) => scene.id === stateScene.id)) {
        return task;
      }

      return {
        ...task,
        scenes: [...task.scenes, stateScene],
      };
    }),
  };
}
