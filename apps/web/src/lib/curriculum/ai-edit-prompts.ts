/**
 * Re-export curriculum AI edit prompts from the shared package.
 *
 * Prompts were previously duplicated here and in the ai app. Single
 * source of truth now lives in `@thorneai/curriculum-ai-prompts`;
 * this module keeps existing web-side imports stable.
 */
export {
  buildInlineEditPrompt,
  buildElementEditPrompt,
  INLINE_PRESETS,
  type InlineEditPromptInput,
  type ElementEditPromptInput,
  type ElementAction,
} from "@thorneai/curriculum-ai-prompts";
