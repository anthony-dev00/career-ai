import { Agent } from "@mastra/core/agent";
import { defaultMastraMemory } from "../../memory";

function toMastraModelName(modelName: string) {
  if (modelName.includes("/")) {
    return modelName;
  }

  return `openai/${modelName}`;
}

export function createWorkSimulationAgent(params: {
  id: string;
  name: string;
  modelName: string;
  instructions: string;
  tools?: Record<string, unknown>;
}) {
  return new Agent({
    id: params.id,
    name: params.name,
    model: toMastraModelName(params.modelName),
    instructions: params.instructions,
    tools: params.tools as never,
    memory: defaultMastraMemory,
  });
}
