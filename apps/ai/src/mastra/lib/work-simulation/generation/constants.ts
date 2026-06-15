export const MODEL_NAME = process.env.OPENAI_MODEL ?? "gpt-5-mini";
export const THINKING_MODEL_NAME = "gpt-5";

export const MAX_GENERATION_ATTEMPTS = 3;
export const MAX_TOOL_COUNT = 50;
export const MAX_TASKS = 6;
export const DEFAULT_TASK_COUNT = 3;
export const MAX_SCENES_PER_TASK = 8;
export const INTERACTION_TURN_LIMIT = 30;

export const REQUIRED_SCENE_TYPES = [
  "CHOICE",
  "CLASSIFY",
  "INTERACTION",
  "DESCRIPTION",
] as const;

export type RequiredSceneType = (typeof REQUIRED_SCENE_TYPES)[number];

export const SCENE_TOOL_NAME: Record<RequiredSceneType, string> = {
  CHOICE: "create_choice_scene",
  CLASSIFY: "create_classify_scene",
  INTERACTION: "create_interaction_scene",
  DESCRIPTION: "create_description_scene",
};
