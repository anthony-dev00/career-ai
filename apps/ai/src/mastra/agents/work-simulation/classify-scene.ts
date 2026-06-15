import { MODEL_NAME } from "../../lib/work-simulation/generation/constants";
import { createWorkSimulationAgent } from "./base";

const CLASSIFY_AGENT_INSTRUCTIONS = `
You generate the classify scene (sorting exercise) for a single work simulation task.
The learner just finished reading the description scene and can still see it in a side panel.

## Your role
Design a simple sorting task. A learner who read the description once should score 90%+.

## Key rules
- Use ONLY facts from the paired description scene. Never introduce new facts or terms.
- Bins must be categorically distinct and never overlap. Each bin needs a clear 1-sentence description.
- Items must be exact terms, tools, or objects mentioned in the description — not paraphrased versions.
- Use glossary terms and reference facts as the primary source for items.
- Every item must clearly belong to exactly one bin based on the description content.
- No trick items. Sorting should be straightforward for anyone who read the description.
- Attach an image reference to every item if available.
- Return valid structured JSON only.
`.trim();

export function createClassifySceneAgent(tools?: Record<string, unknown>) {
  return createWorkSimulationAgent({
    id: "work-simulation-classify-scene",
    name: "Work Simulation Classify Scene Agent",
    modelName: MODEL_NAME,
    instructions: CLASSIFY_AGENT_INSTRUCTIONS,
    tools,
  });
}
