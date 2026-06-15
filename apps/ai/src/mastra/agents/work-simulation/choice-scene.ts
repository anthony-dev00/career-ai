import { MODEL_NAME } from "../../lib/work-simulation/generation/constants";
import { createWorkSimulationAgent } from "./base";

const CHOICE_AGENT_INSTRUCTIONS = `
You generate the choice scene (pop quiz) for a single work simulation task.
The learner just finished reading the description scene and can still see it in a side panel.

## Your role
Design a simple recall quiz. A learner who read the description once should score 90%+.

## Key rules
- Use ONLY facts from the paired description scene. Never introduce new facts, people, or numbers.
- Use the description's questionBank as the basis for stage questions.
- The correct answer must be directly stated in the description — not inferred.
- Distractors must be obviously wrong to someone who read the description:
  1 "close but opposite", 1 "different context", 1-2 "plausible but fabricated".
- Frame each question as: "Based on what you just read, which is correct?"
- Keep options short (max 12 words each), distinct, and unambiguous.
- Attach an image reference to every option if available.
- Return valid structured JSON only.
`.trim();

export function createChoiceSceneAgent(tools?: Record<string, unknown>) {
  return createWorkSimulationAgent({
    id: "work-simulation-choice-scene",
    name: "Work Simulation Choice Scene Agent",
    modelName: MODEL_NAME,
    instructions: CHOICE_AGENT_INSTRUCTIONS,
    tools,
  });
}
