import { createScorer } from "@mastra/core/evals";

import { validateMarkdown } from "../generation/markdoc";

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as UnknownRecord;
}

function extractMarkdown(run: Record<string, unknown>): string | null {
  const output = asRecord(run.output);
  if (!output) {
    return null;
  }

  if (typeof output.markdown === "string" && output.markdown.trim()) {
    return output.markdown;
  }

  const draft = asRecord(output.descriptionDraft);
  if (draft && typeof draft.markdown === "string" && draft.markdown.trim()) {
    return draft.markdown;
  }

  const genericDraft = asRecord(output.draft);
  if (
    genericDraft &&
    typeof genericDraft.markdown === "string" &&
    genericDraft.markdown.trim()
  ) {
    return genericDraft.markdown;
  }

  return null;
}

export const simulationMarkdocScorer = createScorer({
  id: "work-simulation-markdoc-validity",
  description:
    "Validate that generated description scene markdown is valid Markdoc that parses, transforms, and renders without errors against the canonical tag config.",
})
  .generateScore(async ({ run }) => {
    const markdown = extractMarkdown(run as unknown as Record<string, unknown>);
    if (!markdown) {
      return 1;
    }

    const result = await validateMarkdown(markdown);

    if (result.ok && result.warnings.length === 0) {
      return 1;
    }

    if (result.ok && result.warnings.length > 0) {
      return Math.max(0.7, 1 - result.warnings.length * 0.05);
    }

    const errorPenalty = Math.min(result.errors.length * 0.15, 0.8);
    const warningPenalty = Math.min(result.warnings.length * 0.03, 0.2);
    return Math.max(0, 1 - errorPenalty - warningPenalty);
  })
  .generateReason(async ({ run }) => {
    const markdown = extractMarkdown(run as unknown as Record<string, unknown>);
    if (!markdown) {
      return "No description markdown available for Markdoc validation.";
    }

    const result = await validateMarkdown(markdown);

    return JSON.stringify({
      pass: result.ok,
      errorCount: result.errors.length,
      warningCount: result.warnings.length,
      errors: result.errors.slice(0, 10),
      warnings: result.warnings.slice(0, 10),
    });
  });
