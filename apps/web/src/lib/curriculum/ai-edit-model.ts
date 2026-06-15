/**
 * Provider-aware model resolution for curriculum AI edits.
 *
 * Model IDs follow the Mastra convention: "<provider>/<model-id>".
 *
 * Supported providers:
 *   - anthropic  → @ai-sdk/anthropic     → reads ANTHROPIC_API_KEY
 *   - openai     → @ai-sdk/openai        → reads OPENAI_API_KEY
 *
 * The AI SDK provider packages auto-read their respective env keys —
 * no custom CURRICULUM_GENERATION_API_KEY is needed. Just set the
 * right one(s) for whichever provider(s) you want to use.
 *
 * Env precedence (highest → lowest):
 *   CURRICULUM_MODEL       — session default for both lesson regen
 *                            (Layer 3) and inline/element edits
 *                            (Layer 1/2)
 *   AI_EDIT_MODEL          — override just for Layer 1/2
 *
 * Default: anthropic/claude-sonnet-4-6 (Claude preferred for editorial
 * work; Sonnet is fast enough for inline/element latency targets).
 */
import { anthropic } from "@ai-sdk/anthropic";
import { openai } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

const DEFAULT_MODEL = "anthropic/claude-sonnet-4-6";

function splitModelId(raw: string): { provider: string; modelId: string } {
  const slash = raw.indexOf("/");
  if (slash === -1) {
    // No prefix — assume anthropic so the default case stays Claude.
    return { provider: "anthropic", modelId: raw };
  }
  return {
    provider: raw.slice(0, slash).toLowerCase(),
    modelId: raw.slice(slash + 1),
  };
}

/**
 * Returns the AI SDK LanguageModel for the current curriculum AI edit
 * session. `override` lets specific callers (e.g. inline vs element)
 * pick a cheaper model for their layer.
 */
export function resolveAiEditModel(override?: string): {
  model: LanguageModel;
  provider: "anthropic" | "openai";
  modelId: string;
} {
  const raw =
    override ??
    process.env.AI_EDIT_MODEL ??
    process.env.CURRICULUM_MODEL ??
    DEFAULT_MODEL;
  const { provider, modelId } = splitModelId(raw);

  switch (provider) {
    case "anthropic":
      return { model: anthropic(modelId), provider: "anthropic", modelId };
    case "openai":
      return { model: openai(modelId), provider: "openai", modelId };
    default:
      throw new Error(
        `Unsupported curriculum AI edit provider: "${provider}" (from "${raw}"). Supported: anthropic, openai.`,
      );
  }
}

/**
 * Check whether the API key for a provider is configured. Layer 1/2
 * endpoints surface this as a 503 so the UI shows a clear "set key"
 * message rather than a generic LLM error.
 */
export function apiKeyAvailable(provider: "anthropic" | "openai"): boolean {
  if (provider === "anthropic") return !!process.env.ANTHROPIC_API_KEY;
  if (provider === "openai") return !!process.env.OPENAI_API_KEY;
  return false;
}
