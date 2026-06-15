import { type LogLevel, PinoLogger } from "@mastra/loggers";

function resolveLogLevel() {
  const raw = process.env.MASTRA_LOG_LEVEL?.trim().toLowerCase();
  switch (raw) {
    case "debug":
    case "info":
    case "warn":
    case "error":
      return raw satisfies LogLevel;
    default:
      return "info" satisfies LogLevel;
  }
}

export const mastraLogger = new PinoLogger({
  name: "Mastra",
  level: resolveLogLevel(),
});

export const workSimulationLogger = mastraLogger.child({
  domain: "work-simulation",
});

export const cvWorkflowLogger = mastraLogger.child({
  domain: "cv-workflow",
});

export const imageGenerationLogger = mastraLogger.child({
  domain: "image-generation",
});

export const speechWorkflowLogger = mastraLogger.child({
  domain: "speech-workflow",
});
