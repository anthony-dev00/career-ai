export { createWorkSimulationPlannerAgent } from "./planner";
export { createDescriptionSceneAgent } from "./description-scene";
export { createChoiceSceneAgent } from "./choice-scene";
export { createClassifySceneAgent } from "./classify-scene";
export { createInteractionSceneAgent } from "./interaction-scene";
export { createTurnScorerAgent } from "./turn-scorer";

import { createWorkSimulationPlannerAgent } from "./planner";
import { createDescriptionSceneAgent } from "./description-scene";
import { createChoiceSceneAgent } from "./choice-scene";
import { createClassifySceneAgent } from "./classify-scene";
import { createInteractionSceneAgent } from "./interaction-scene";
import { createTurnScorerAgent } from "./turn-scorer";

export const workSimulationPlannerAgent = createWorkSimulationPlannerAgent();
export const workSimulationDescriptionSceneAgent = createDescriptionSceneAgent();
export const workSimulationChoiceSceneAgent = createChoiceSceneAgent();
export const workSimulationClassifySceneAgent = createClassifySceneAgent();
export const workSimulationInteractionSceneAgent = createInteractionSceneAgent();
export const workSimulationTurnScorerAgent = createTurnScorerAgent();
