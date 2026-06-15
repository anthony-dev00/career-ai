"use client";

import { useMemo, useState, useTransition } from "react";

import {
  commitAiEdit,
  spliceElementInPlate,
  type AiEditTarget,
} from "@/lib/curriculum/ai-edit-client";
import { CurriculumViewer } from "@/components/curriculum/editor/CurriculumViewer";

/**
 * Plan 5 Layer 2 — Per-element AI menu + diff preview.
 *
 * Renders a small AI icon-button on every editable block. Clicking opens
 * a menu with actions (Regenerate / Harder / Easier / Replace / Rewrite)
 * plus a free-form prompt and "why is this wrong?" reason box. On submit,
 * POSTs to /api/curriculum/ai-edit/element and opens a diff preview
 * (current vs proposed). Accept splices the proposal into the tree and
 * commits via PATCH with `attribution: { kind: AI_ELEMENT, summary }`.
 */

type ElementAction = "regenerate" | "harder" | "easier" | "replace" | "rewrite";

interface AiElementMenuProps {
  /** Stable identifier used only for LLM observability (logged with the
   *  proposal request). Not load-bearing. */
  lessonId: string;
  /** When provided, accept commits the spliced tree via the correct
   *  endpoint for the target scope (class / master / branch). Omit to
   *  keep the component in preview-only mode. */
  target?: AiEditTarget;
  elementType: string;
  element: Record<string, unknown>;
  /** Full current Plate tree — needed so accept can splice + commit. */
  currentPlate?: unknown[];
  /** Called after a successful commit with the new tree, so the editor
   *  can update its local state. */
  onAccepted?: (newPlate: unknown[]) => void;
}

const ACTIONS: Array<{ id: ElementAction; label: string }> = [
  { id: "regenerate", label: "Regenerate" },
  { id: "harder", label: "Make harder" },
  { id: "easier", label: "Make easier" },
  { id: "replace", label: "Replace" },
  { id: "rewrite", label: "Rewrite" },
];

export function AiElementMenu({
  lessonId,
  target,
  elementType,
  element,
  currentPlate,
  onAccepted,
}: AiElementMenuProps) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [reason, setReason] = useState("");
  const [proposal, setProposal] = useState<Record<string, unknown> | null>(null);
  const [lastAction, setLastAction] = useState<ElementAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // CurriculumViewer expects a Plate root (array of elements). Inline
  // nodes can't render standalone — wrap them in a `p` carrier. We
  // re-use these memoized arrays so the viewer's internal clone guard
  // doesn't thrash on every render.
  const currentRoot = useMemo(() => [wrapForViewer(element)], [element]);
  const proposedRoot = useMemo(
    () => (proposal ? [wrapForViewer(proposal)] : []),
    [proposal],
  );

  function run(action: ElementAction) {
    setError(null);
    setProposal(null);
    setLastAction(action);
    startTransition(async () => {
      try {
        const res = await fetch("/api/curriculum/ai-edit/element", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            elementType,
            element,
            action,
            userPrompt: prompt.trim() || undefined,
            reason: reason.trim() || undefined,
            lessonId,
          }),
        });
        if (!res.ok) {
          setError(`API error: ${res.status}`);
          return;
        }
        const data: { proposal: Record<string, unknown>; stub?: boolean } =
          await res.json();
        setProposal(data.proposal);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  }

  function accept() {
    if (!proposal || !currentPlate) return;
    startTransition(async () => {
      const nextPlate = spliceElementInPlate(currentPlate, element, proposal);
      if (target) {
        const summaryParts = [
          `element=${elementType}`,
          `action=${lastAction ?? "unknown"}`,
        ];
        if (prompt.trim()) summaryParts.push(`prompt=${prompt.trim().slice(0, 120)}`);
        if (reason.trim()) summaryParts.push(`reason=${reason.trim().slice(0, 120)}`);
        const result = await commitAiEdit({
          target,
          plate: nextPlate,
          kind: "AI_ELEMENT",
          summary: summaryParts.join(" | "),
        });
        if (!result.ok) {
          setError(result.error ?? "commit failed");
          return;
        }
      }
      onAccepted?.(nextPlate);
      setOpen(false);
      setProposal(null);
      setPrompt("");
      setReason("");
      setLastAction(null);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-border bg-background text-xs hover:bg-accent"
        aria-label="AI edit this element"
        title="AI edit this element"
      >
        ✦
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-xl border border-border bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                AI edit · {elementType}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setProposal(null);
                }}
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                Close
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-muted-foreground">Current</div>
                <div className="mt-1 max-h-64 overflow-auto rounded-md border border-border bg-muted/30 p-3">
                  <CurriculumViewer content={currentRoot} />
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Proposed</div>
                <div
                  className={`mt-1 max-h-64 overflow-auto rounded-md border p-3 ${
                    proposal
                      ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30"
                      : "border-border bg-muted/30"
                  }`}
                >
                  {proposal ? (
                    <CurriculumViewer content={proposedRoot} />
                  ) : (
                    <p className="text-sm italic text-muted-foreground">
                      {pending ? "Generating…" : "(no proposal yet)"}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {ACTIONS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={pending}
                  onClick={() => run(a.id)}
                  className="rounded-md border border-border bg-background px-2.5 py-1 text-xs hover:bg-accent disabled:opacity-50"
                >
                  {a.label}
                </button>
              ))}
            </div>

            <div className="mt-3 space-y-2">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={2}
                placeholder="Optional extra instruction (e.g., 'focus on test-taking strategy')"
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
              />
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why is this wrong? (optional, audit-logged)"
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"
              />
            </div>

            {error ? (
              <div className="mt-3 rounded-md border border-rose-300 bg-rose-50 px-2 py-1.5 text-xs text-rose-900">
                {error}
              </div>
            ) : null}

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={!proposal || !currentPlate || pending}
                onClick={accept}
                className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                title={
                  !currentPlate
                    ? "currentPlate not provided — accept is disabled"
                    : undefined
                }
              >
                {pending ? "Committing…" : "Accept proposal"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/**
 * Wrap a raw Plate node so it's renderable as a CurriculumViewer root.
 * Element nodes pass through unchanged; text-only nodes get a paragraph
 * carrier so Slate accepts them as an element root.
 */
function wrapForViewer(node: Record<string, unknown>): Record<string, unknown> {
  if (typeof node.type === "string" && Array.isArray(node.children)) {
    return node;
  }
  return { type: "p", children: [node] };
}
