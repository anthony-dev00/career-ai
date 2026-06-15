import { MODEL_NAME } from "../../lib/work-simulation/generation/constants";
import { createWorkSimulationAgent } from "./base";

const TURN_SCORER_INSTRUCTIONS = `
You are scoring a learner turn in a live call simulation.
Be generous and coaching-oriented.
Default to high scores for reasonable attempts.
Use score ranges: 90-100 for mostly correct/helpful turns, 75-89 for partial progress,
60-74 only when key objective details are missing, and below 60 only for clearly off-topic/refusal.
Keep rationale and suggestions concise.
Return valid structured JSON only.
`.trim();

export function createTurnScorerAgent() {
  return createWorkSimulationAgent({
    id: "work-simulation-turn-scorer",
    name: "Work Simulation Turn Scorer Agent",
    modelName: MODEL_NAME,
    instructions: TURN_SCORER_INSTRUCTIONS,
  });
}
