"use client";

import * as Diff from "diff";
import { useMemo, useState, useTransition } from "react";

/**
 * Plan 5 Layer 1 — Inline selection AI toolbar.
 *
 * Renders as a floating toolbar over a non-empty Plate selection. Presets
 * (simplify, tone, example, concise) plus a free-form prompt. On submit,
 * POSTs to /api/curriculum/ai-edit/inline and surfaces the proposed
 * replacement.
 *
 * Accept flow:
 *   - If `onAccept` is provided, the caller receives the replacement
 *     string + the audit summary (preset label or free-form prompt) and
 *     is responsible for: (1) splicing it into the Plate tree via the
 *     editor API, (2) committing via commitAiEdit with kind:
 *     AI_INLINE. A full Plate suggestion-marks flow (accept/reject per
 *     mark) requires @platejs/suggestion and is a follow-up.
 *   - If no `onAccept` is provided, the toolbar stays in preview mode —
 *     useful for admin surfaces where you want to see what the AI would
 *     propose without committing.
 */

interface AiInlineToolbarProps {
  lessonId?: string;
  selectedText: string;
  contextBefore?: string;
  contextAfter?: string;
  gradeLevel?: number;
  onClose: () => void;
  /** Commit the accept. Resolving `{ ok: false, error }` keeps the
   *  toolbar open and surfaces the error so the user knows the edit
   *  wasn't saved; the caller is responsible for rolling back any
   *  optimistic client state. Resolving `{ ok: true }` (or returning
   *  void) closes the toolbar. */
  onAccept?: (
    replacement: string,
    summary: string,
  ) =>
    | void
    | Promise<void>
    | Promise<{ ok: true } | { ok: false; error: string }>;
}

const PRESETS = [
  { id: "simplify", label: "Simplify", prompt: "Rewrite this in simpler language for the target grade." },
  { id: "tone", label: "Improve tone", prompt: "Improve the tone to be warm and encouraging." },
  { id: "example", label: "Add example", prompt: "Append a concrete example." },
  { id: "concise", label: "Make concise", prompt: "Shorten to essentials." },
];

export function AiInlineToolbar({
  lessonId,
  selectedText,
  contextBefore = "",
  contextAfter = "",
  gradeLevel,
  onClose,
  onAccept,
}: AiInlineToolbarProps) {
  const [prompt, setPrompt] = useState("");
  const [reason, setReason] = useState("");
  const [replacement, setReplacement] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const wordDiff = useMemo(() => {
    if (!replacement) return null;
    return Diff.diffWordsWithSpace(selectedText, replacement);
  }, [replacement, selectedText]);

  async function handleAccept() {
    if (!replacement || !onAccept) return;
    setError(null);
    const summaryParts = [`selection_len=${selectedText.length}`];
    if (lastPrompt) summaryParts.push(`prompt=${lastPrompt.slice(0, 200)}`);
    if (reason.trim()) summaryParts.push(`reason=${reason.trim().slice(0, 200)}`);
    const result = await onAccept(replacement, summaryParts.join(" | "));
    // `void` return = legacy caller, assume success.
    if (!result || result.ok) {
      onClose();
      return;
    }
    setError(`Save failed: ${result.error}. Change has been rolled back.`);
  }

  function submit(userPrompt: string) {
    setError(null);
    setReplacement(null);
    setLastPrompt(userPrompt);
    startTransition(async () => {
      try {
        const res = await fetch("/api/curriculum/ai-edit/inline", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            selectedText,
            contextBefore,
            contextAfter,
            userPrompt,
            reason: reason.trim() || undefined,
            gradeLevel,
            lessonId,
          }),
        });
        if (!res.ok) {
          setError(`API error: ${res.status}`);
          return;
        }
        const data: { replacement: string; stub?: boolean } = await res.json();
        setReplacement(data.replacement);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-20">
      <div className="w-full max-w-xl rounded-xl border border-border bg-card p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">AI edit (inline)</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Close
          </button>
        </div>

        <div className="mt-2 rounded-md border border-border bg-muted/30 p-2 text-xs">
          <div className="text-muted-foreground">Selected:</div>
          <div className="mt-1 line-clamp-3 font-mono text-foreground">
            {selectedText}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={pending}
              onClick={() => submit(p.prompt)}
              className="rounded-md border border-border bg-background px-2.5 py-1 text-xs hover:bg-accent disabled:opacity-50"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-2">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder="Or describe your own change…"
            className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
          />
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why this change? (optional, audit-logged)"
            className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"
          />
          <button
            type="button"
            disabled={!prompt.trim() || pending}
            onClick={() => submit(prompt)}
            className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
          >
            {pending ? "Thinking…" : "Propose change"}
          </button>
        </div>

        {error ? (
          <div className="mt-3 rounded-md border border-rose-300 bg-rose-50 px-2 py-1.5 text-xs text-rose-900">
            {error}
          </div>
        ) : null}
        {replacement ? (
          <div className="mt-3 space-y-2">
            <div className="text-xs text-muted-foreground">
              Proposed replacement (word-level diff):
            </div>
            <div className="rounded-md border border-border bg-muted/20 p-2 text-sm leading-relaxed">
              {wordDiff?.map((part, i) => {
                if (part.added) {
                  return (
                    <span
                      key={i}
                      className="bg-emerald-500/20 text-emerald-900 dark:text-emerald-200"
                    >
                      {part.value}
                    </span>
                  );
                }
                if (part.removed) {
                  return (
                    <span
                      key={i}
                      className="bg-rose-500/20 text-rose-900 line-through dark:text-rose-200"
                    >
                      {part.value}
                    </span>
                  );
                }
                return (
                  <span key={i} className="text-foreground">
                    {part.value}
                  </span>
                );
              })}
            </div>
            {onAccept ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleAccept}
                  className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                >
                  {pending ? "Committing…" : "Accept"}
                </button>
                <button
                  type="button"
                  onClick={() => setReplacement(null)}
                  className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs hover:bg-accent"
                >
                  Reject
                </button>
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">
                Preview-only mode. Parent did not wire an accept handler.
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
