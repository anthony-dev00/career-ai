"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  startRegenerationBranch,
  type StartBranchResult,
} from "@/app/admin/curriculum/docs/[docId]/actions";
import { Sparkles } from "lucide-react";

interface RegenBranchDialogProps {
  docId: string;
}

/**
 * Layer 3 wholesale regen entry point. Creates a branch off the doc's
 * current state — LLM regen runs against the branch and admin reviews
 * via diff viewer before merging back to main.
 */
export function RegenBranchDialog({ docId }: RegenBranchDialogProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<StartBranchResult | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const canSubmit = reason.trim().length >= 10 && !pending;

  function handleSubmit() {
    setResult(null);
    startTransition(async () => {
      const r = await startRegenerationBranch(docId, reason);
      setResult(r);
      if (r.ok) router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setResult(null);
        }}
        className="inline-flex h-8 w-full items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 text-sm font-medium text-amber-800 transition-colors hover:bg-amber-100"
      >
        <Sparkles className="h-4 w-4" />
        Start regen branch
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-lg">
            <h3 className="text-base font-semibold text-foreground">
              Start AI regeneration branch
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Creates a named branch{" "}
              <code className="font-mono">regen-YYYY-MM-DD-N</code> off the
              current state. The AI regeneration pipeline writes into the
              branch; main is untouched until you merge.
            </p>

            <label className="mt-4 flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">
                Reason (≥ 10 chars, audit-logged)
              </span>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="rounded-md border border-border bg-background px-2 py-1.5"
              />
            </label>

            {result && !result.ok ? (
              <div className="mt-3 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
                {result.error}
              </div>
            ) : null}
            {result && result.ok ? (
              <div className="mt-3 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                Branch{" "}
                <code className="font-mono">{result.branchName}</code>{" "}
                created. Open branches can now run the regeneration action
                and be reviewed before merge.
              </div>
            ) : null}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setReason("");
                  setResult(null);
                }}
                className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-sm hover:bg-accent"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={handleSubmit}
                className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
              >
                {pending ? "Creating…" : "Create branch"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
