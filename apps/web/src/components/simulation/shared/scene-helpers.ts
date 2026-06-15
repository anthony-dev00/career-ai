import type {
  SimulationSceneState,
  SimulationTaskState,
} from "@/types/simulations/session";

export interface SceneOrderEntry {
  taskId: string;
  taskIndex: number;
  sceneIndex: number;
  scene: SimulationSceneState;
}

export function sceneHasContent(scene: SimulationSceneState): boolean {
  switch (scene.type) {
    case "CHOICE":
      return Boolean(scene.choice?.content);
    case "CLASSIFY":
      return Boolean(scene.classify?.content);
    case "INTERACTION":
      return Boolean(scene.interaction?.content);
    case "DESCRIPTION":
      return Boolean(scene.descriptionDocument?.markdown);
    default:
      return false;
  }
}

export function flattenSceneOrder(
  tasks: SimulationTaskState[],
): SceneOrderEntry[] {
  return tasks.flatMap((task, taskIndex) =>
    task.scenes.map((scene, sceneIndex) => ({
      taskId: task.id,
      taskIndex,
      sceneIndex,
      scene,
    })),
  );
}

export type TaskFlowStatus = "drafting" | "unlocked" | "completed";

export interface TaskFlowMeta {
  status: TaskFlowStatus;
  totalScenes: number;
  completedScenes: number;
  readyScenes: number;
  unlockedScenes: number;
  firstUnlockedSceneId: string | null;
}

export function deriveTaskFlowMeta(task: SimulationTaskState): TaskFlowMeta {
  const totalScenes = task.scenes.length;
  const completionFlags = task.scenes.map(
    (scene) => scene.progress?.completed ?? false,
  );
  const completedScenes = completionFlags.filter(Boolean).length;
  const allScenesCompleted = totalScenes > 0 && completedScenes === totalScenes;
  let readyScenes = 0;
  let unlockedScenes = 0;
  let firstUnlockedSceneId: string | null = null;

  task.scenes.forEach((scene) => {
    const ready = sceneHasContent(scene);
    if (!ready) {
      return;
    }
    readyScenes += 1;

    unlockedScenes += 1;
    if (!firstUnlockedSceneId) {
      firstUnlockedSceneId = scene.id;
    }
  });

  const status: TaskFlowStatus = (() => {
    if (allScenesCompleted) {
      return "completed";
    }
    if (readyScenes === 0) {
      return "drafting";
    }
    return "unlocked";
  })();

  return {
    status,
    totalScenes,
    completedScenes,
    readyScenes,
    unlockedScenes,
    firstUnlockedSceneId,
  };
}

// Determines if score view should be unlocked: all non-description scenes
// are completed and scored, while interaction scenes only require completion.
export function isScoreUnlocked(
  state: SimulationTaskState[] | { tasks: SimulationTaskState[] },
  scoring: { scenes: Record<string, { status?: string } | undefined> },
): boolean {
  const tasks = Array.isArray(state) ? state : state.tasks;
  const scorable = tasks
    .flatMap((task) => task.scenes)
    .filter((scene) => scene.type !== "DESCRIPTION");

  if (!scorable.length) {
    return false;
  }

  return scorable.every((scene) => {
    const completed = scene.progress?.completed ?? false;
    if (!completed) return false;
    if (scene.type === "INTERACTION") {
      return true;
    }
    const score = scoring.scenes[scene.id];
    return score?.status === "completed";
  });
}
