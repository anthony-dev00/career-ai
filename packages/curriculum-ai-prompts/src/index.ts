/**
 * Shared curriculum AI edit prompts.
 *
 * Single source of truth for the Layer 1 (inline selection) and
 * Layer 2 (per-element) AI edit prompt templates. Consumed by:
 *   - apps/web/src/app/api/curriculum/ai-edit/inline/route.ts
 *   - apps/web/src/app/api/curriculum/ai-edit/element/route.ts
 *   - apps/ai/src/mastra/agents/curriculum/ai-editor.ts (and related
 *     workflow steps if/when Layer 3 wants to reuse the same templates)
 *
 * Previously these lived as two copies (one web-side, one ai-side)
 * with a comment saying "keep in sync." Guaranteed drift. Promoted to
 * this package so both sides import the same functions.
 */

// --- Inline (Layer 1) -------------------------------------------------------

export interface InlineEditPromptInput {
  selectedText: string;
  contextBefore: string;
  contextAfter: string;
  userPrompt: string;
  reason?: string;
  gradeLevel?: number;
}

export function buildInlineEditPrompt(input: InlineEditPromptInput): string {
  const gradeLine = input.gradeLevel
    ? `The target grade level is ${input.gradeLevel}.`
    : "";
  const reasonLine = input.reason
    ? `Reason from the editor: ${input.reason}`
    : "";

  return `You are a curriculum editor. Rewrite ONLY the [SELECTED] block below according to the user's instruction. Preserve voice, formatting, and surrounding context. Return the replacement text only — no commentary, no markdown fences.

${gradeLine}
${reasonLine}

Instruction: ${input.userPrompt}

[CONTEXT BEFORE]
${input.contextBefore}

[SELECTED]
${input.selectedText}

[CONTEXT AFTER]
${input.contextAfter}

Replacement for [SELECTED]:`;
}

export const INLINE_PRESETS: Array<{
  id: string;
  label: string;
  prompt: string;
}> = [
  {
    id: "simplify",
    label: "Simplify",
    prompt: "Rewrite this in simpler language for the target grade level.",
  },
  {
    id: "tone",
    label: "Improve tone",
    prompt:
      "Improve the tone to be warm and encouraging without being condescending.",
  },
  {
    id: "example",
    label: "Add example",
    prompt:
      "Append a concrete, grade-appropriate example that illustrates the main idea.",
  },
  {
    id: "concise",
    label: "Make concise",
    prompt: "Shorten this to the essential points without losing meaning.",
  },
];

// --- Element (Layer 2) ------------------------------------------------------

export type ElementAction =
  | "regenerate"
  | "harder"
  | "easier"
  | "replace"
  | "rewrite";

export interface ElementEditPromptInput {
  elementType: string;
  /** `JSON.stringify(element, null, 2)` of the Plate element being edited. */
  elementJson: string;
  action: ElementAction;
  userPrompt?: string;
  reason?: string;
  lessonContext?: string;
}

const ACTION_INSTRUCTIONS: Record<ElementAction, string> = {
  regenerate:
    "Produce an alternative version of this element with the same intent and structure.",
  harder:
    "Produce a version of this element that is more challenging for the target grade.",
  easier:
    "Produce a version of this element that is easier and more accessible.",
  replace:
    "Replace this element with something functionally equivalent but fresh.",
  rewrite:
    "Rewrite this element for clarity while preserving the learning objective.",
};

export function buildElementEditPrompt(input: ElementEditPromptInput): string {
  const actionLine = ACTION_INSTRUCTIONS[input.action];
  const userLine = input.userPrompt
    ? `Additional instruction: ${input.userPrompt}`
    : "";
  const reasonLine = input.reason
    ? `The editor flagged this element because: ${input.reason}`
    : "";
  const lessonLine = input.lessonContext
    ? `Lesson context (for tone/topic only — do not copy): ${input.lessonContext}`
    : "";

  return `You are a curriculum editor. Produce ONE replacement element that matches the original's Plate JSON shape exactly (same top-level \`type\` and nested structure). Return JSON only — no markdown fences, no commentary.

Element type: ${input.elementType}
Action: ${actionLine}
${userLine}
${reasonLine}
${lessonLine}

Original element:
${input.elementJson}

Replacement element JSON:`;
}
