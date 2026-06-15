import { z } from "zod";

import type { WorkSimulationRunInput } from "../../../lib/work-simulation/runtime";
import type {
  ChoiceSceneDraft,
  ClassifySceneDraft,
  DescriptionSceneDraft,
  InteractionSceneDraft,
  PlannedTask,
  WorkSimulationPlan,
} from "../../../lib/work-simulation/generation/agent-schemas";
import type { PdfContextMatch } from "../../../lib/work-simulation/search/search-pdf-context";
import type { SimulationGenerationState } from "../../../lib/work-simulation/types/session";
import { taskSceneStepResultSchema } from "../schemas";

export type BootstrapData = WorkSimulationRunInput & {
  state: SimulationGenerationState;
  pdfContext: PdfContextMatch[];
};

export type PlannedData = BootstrapData & {
  plan: WorkSimulationPlan;
};

export type TaskExecutionData = PlannedTask & {
  slot: number;
  taskId: string;
};

export type ExecutionPlanData = WorkSimulationRunInput & {
  pdfContext: PdfContextMatch[];
  plan: WorkSimulationPlan;
  taskExecutions: TaskExecutionData[];
};

export type TaskWorkflowInputData = Omit<ExecutionPlanData, "taskExecutions"> & {
  taskExecution: TaskExecutionData;
};

export type SceneStepResult = z.infer<typeof taskSceneStepResultSchema>;
export type SceneType = SceneStepResult["sceneType"];

export type GeneratedSceneStatus<Scene extends SceneType> = {
  sceneType: Scene;
  status: "existing" | "pending";
  sceneId: string | null;
};

export type ChoiceGenerationResult = {
  sceneStatus: GeneratedSceneStatus<"CHOICE">;
  generationPrompt: string | null;
  draft: ChoiceSceneDraft | null;
};

export type ClassifyGenerationResult = {
  sceneStatus: GeneratedSceneStatus<"CLASSIFY">;
  generationPrompt: string | null;
  draft: ClassifySceneDraft | null;
};

export type InteractionGenerationResult = {
  sceneStatus: GeneratedSceneStatus<"INTERACTION">;
  generationPrompt: string | null;
  draft: InteractionSceneDraft | null;
};

export type SceneDraft =
  | DescriptionSceneDraft
  | ChoiceSceneDraft
  | ClassifySceneDraft
  | InteractionSceneDraft;

