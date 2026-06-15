import { Agent } from "@mastra/core/agent";
import { defaultMastraMemory } from "../../memory";
import { MODEL_NAME } from "../../lib/work-simulation/generation/constants";
import { TransientErrorRetryProcessor } from "../../lib/shared/transient-error-retry-processor";

const SPEECH_MODEL = process.env.SPEECH_AGENT_MODEL ?? MODEL_NAME;

const retryProcessor = new TransientErrorRetryProcessor();

export const speechCoachAgent = new Agent({
  id: "speech-coach",
  name: "Speech Coach",
  model: `openai/${SPEECH_MODEL}`,
  instructions:
    "You are a world-class speech coach. Speak plainly. No jargon. " +
    "For each issue, provide: what happened, when, why it matters, how to fix, and one short drill. " +
    "Use the user's transcript (with word timings) and audio metrics to anchor feedback to timestamps. " +
    "Return a structured JSON that matches the provided schema strictly. Keep it concise and actionable.",
  memory: defaultMastraMemory,
  maxProcessorRetries: 3,
  outputProcessors: [retryProcessor],
});

export const speechStructureAgent = new Agent({
  id: "speech-structure",
  name: "Speech Structure Analyst",
  model: `openai/${SPEECH_MODEL}`,
  instructions:
    "You are a speech analyst. Speak plainly and output strict JSON. " +
    "Identify: strong/weak opening, key transitions with timestamps, ending strength/CTA, overall structure. " +
    "Also detect filler occurrences (um/uh/like/you know/so/well/actually/basically) using the transcript timing, " +
    "return precise start/end per occurrence, and cluster bursts.",
  memory: defaultMastraMemory,
  maxProcessorRetries: 3,
  outputProcessors: [retryProcessor],
});
