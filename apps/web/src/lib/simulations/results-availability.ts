import { SimulationSceneType } from "@thorneai/db";

export interface SimulationResultAvailabilityScene {
  type: SimulationSceneType;
  completed: boolean;
  scoreStatus: string | null;
}

export interface SimulationResultAvailabilityTask {
  scenes: SimulationResultAvailabilityScene[];
}

// Results are available when every non-description scene is completed.
// Choice/classify additionally require completed scoring records.
export function isSimulationResultsAvailable(
  tasks: SimulationResultAvailabilityTask[],
): boolean {
  const scorableScenes = tasks
    .flatMap((task) => task.scenes)
    .filter((scene) => scene.type !== SimulationSceneType.DESCRIPTION);

  if (!scorableScenes.length) {
    return false;
  }

  return scorableScenes.every((scene) => {
    if (!scene.completed) {
      return false;
    }
    if (scene.type === SimulationSceneType.INTERACTION) {
      return true;
    }
    return scene.scoreStatus === "completed";
  });
}
