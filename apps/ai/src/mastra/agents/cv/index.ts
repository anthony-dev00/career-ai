import { Agent } from "@mastra/core/agent";
import { defaultMastraMemory } from "../../memory";
import { TransientErrorRetryProcessor } from "../../lib/shared/transient-error-retry-processor";

const CV_MODEL = `openai/${process.env.CV_AGENT_MODEL ?? process.env.OPENAI_MODEL ?? "gpt-5-mini"}`;

const retryProcessor = new TransientErrorRetryProcessor();

export const cvSectionExtractorAgent = new Agent({
  id: "cv-section-extractor",
  name: "CV Section Extractor",
  model: CV_MODEL,
  instructions:
    "You are an expert CV parser. Extract structured data from CV text and return valid JSON matching the provided schema.",
  memory: defaultMastraMemory,
  maxProcessorRetries: 3,
  outputProcessors: [retryProcessor],
});

export const cvSectionAnalyzerAgent = new Agent({
  id: "cv-section-analyzer",
  name: "CV Section Analyzer",
  model: CV_MODEL,
  instructions:
    "You are an expert CV reviewer and career coach. Analyze CV sections and return structured JSON matching the provided schema.",
  memory: defaultMastraMemory,
  maxProcessorRetries: 3,
  outputProcessors: [retryProcessor],
});
