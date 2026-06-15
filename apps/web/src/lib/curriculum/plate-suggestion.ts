/**
 * Helpers for driving @platejs/suggestion from AI flows.
 *
 * The suggestion plugin (registered in editor/plate-config.ts) lets us
 * annotate a Plate tree with insertion/deletion/replacement marks so
 * the user can accept/reject changes inline rather than seeing a
 * side-by-side diff.
 *
 * Call flow for Layer 1 (inline AI edit):
 *   1. User selects text → AiInlineToolbar collects context + prompt.
 *   2. Server returns a replacement string.
 *   3. Caller builds the replacement tree: splice the replacement into
 *      the current Plate tree at the selection (editor-specific — the
 *      parent has access to the editor transform API).
 *   4. applyInlineSuggestion(editor, newTree, { userId }) annotates the
 *      tree with suggestion marks and sets the editor value.
 *   5. User clicks accept/reject per mark (via
 *      acceptSuggestionDescription / rejectSuggestionDescription below),
 *      which the plugin resolves into actual tree changes.
 *   6. Caller commits via commitAiEdit with kind: AI_INLINE.
 */
import {
  acceptSuggestion as baseAccept,
  rejectSuggestion as baseReject,
  diffToSuggestions,
  type TResolvedSuggestion,
} from "@platejs/suggestion";
import type { Descendant, SlateEditor } from "platejs";

/**
 * Annotate the editor's current value with suggestion marks reflecting
 * the diff between `currentValue` and `newValue`. The editor stays in
 * "suggesting mode" until each suggestion is accepted or rejected.
 */
export function applyInlineSuggestion(
  editor: SlateEditor,
  currentValue: Descendant[],
  newValue: Descendant[],
): void {
  diffToSuggestions(editor, currentValue, newValue, {
    // Default accept/reject props — consumers can override via the
    // SuggestionPlugin config if they need per-user attribution.
  });
}

export function acceptSuggestionDescription(
  editor: SlateEditor,
  description: TResolvedSuggestion,
): void {
  baseAccept(editor, description);
}

export function rejectSuggestionDescription(
  editor: SlateEditor,
  description: TResolvedSuggestion,
): void {
  baseReject(editor, description);
}
