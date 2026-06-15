"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  abandonBranch,
  mergeBranchToMain,
  runRegenerationOnBranch,
  type AbandonBranchResult,
  type MergeBranchResult,
  type RunBranchRegenResult,
} from "@/app/admin/curriculum/docs/[docId]/actions";

interface BranchActionsProps {
  docId: string;
  branchId: string;
  branchName: string;
  status: "OPEN" | "MERGED" | "ABANDONED";
}

export function BranchActions({
  docId,
  branchId,
  branchName,
  status,
}: BranchActionsProps) {
  const [open, setOpen] = useState<null | "merge" | "abandon" | "regen">(null);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<
    MergeBranchResult | AbandonBranchResult | RunBranchRegenResult | null
  >(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function close() {
    setOpen(null);
    setNote("");
    setResult(null);
  }

  function runMerge() {
    startTransition(async () => {
      const r = await mergeBranchToMain(docId, branchId, note);
      setResult(r);
      if (r.ok) {
        router.refresh();
        setTimeout(close, 1500);
      }
    });
  }

  function runAbandon() {
    startTransition(async () => {
      const r = await abandonBranch(docId, branchId, note);
      setResult(r);
      if (r.ok) {
        router.refresh();
        setTimeout(close, 1500);
      }
    });
  }

  function runRegen() {
    startTransition(async () => {
      const r = await runRegenerationOnBranch(docId, branchId, note);
      setResult(r);
      if (r.ok) {
        router.refresh();
        setTimeout(close, 1500);
      }
    });
  }

  if (status !== "OPEN") {
    return (
      <span className="text-xs text-muted-foreground">
        {status.toLowerCase()}
      </span>
    );
  }

  return (
    <>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setOpen("regen")}
          className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
        >
          Run regen
        </button>
        <button
          type="button"
          onClick={() => setOpen("merge")}
          className="rounded-md bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        >
          Merge
        </button>
        <button
          type="button"
          onClick={() => setOpen("abandon")}
          className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-900 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200"
        >
          Abandon
        </button>
      </div>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-lg">
            <h3 className="text-base font-semibold text-foreground">
              {open === "merge" && `Merge branch '${branchName}' into main`}
              {open === "abandon" && `Abandon branch '${branchName}'`}
              {open === "regen" && `Run regen on '${branchName}'`}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {open === "merge" &&
                "Materializes the branch's current state and writes it as an AI_WHOLESALE update on main. The branch is marked MERGED; its history is preserved."}
              {open === "abandon" &&
                "Marks the branch ABANDONED. Its updates stay in the DB for audit."}
              {open === "regen" &&
                "Runs the AI lesson-regeneration pipeline against this branch only. Main stays untouched until you merge."}
            </p>

            <label className="mt-4 flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">
                {open === "regen" ? "Prompt / instruction" : "Note (optional, audit-logged)"}
              </span>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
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
                Done.{" "}
                {"updateId" in result && result.updateId
                  ? `update ${result.updateId.slice(0, 12)}…`
                  : null}
              </div>
            ) : null}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={close}
                className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-sm hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending || (open === "regen" && note.trim().length < 3)}
                onClick={() => {
                  if (open === "merge") runMerge();
                  else if (open === "abandon") runAbandon();
                  else if (open === "regen") runRegen();
                }}
                className={
                  open === "abandon"
                    ? "inline-flex h-9 items-center rounded-md bg-rose-600 px-3 text-sm font-medium text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                    : "inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                }
              >
                {pending
                  ? "Working…"
                  : open === "merge"
                    ? "Confirm merge"
                    : open === "abandon"
                      ? "Confirm abandon"
                      : "Run"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
