"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { rewindDoc, type RewindResult } from "@/app/admin/curriculum/docs/[docId]/actions";
import { Undo2 } from "lucide-react";

interface VersionOption {
  id: string;
  name: string;
  createdAt: string;
}

interface RewindDialogProps {
  docId: string;
  versions: VersionOption[];
}

export function RewindDialog({ docId, versions }: RewindDialogProps) {
  const [open, setOpen] = useState(false);
  const [versionId, setVersionId] = useState("");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState("");
  const [result, setResult] = useState<RewindResult | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const canSubmit =
    !!versionId && reason.trim().length >= 10 && confirm === "REWIND" && !pending;

  function reset() {
    setVersionId("");
    setReason("");
    setConfirm("");
    setResult(null);
  }

  function handleSubmit() {
    setResult(null);
    startTransition(async () => {
      const r = await rewindDoc(docId, versionId, reason);
      setResult(r);
      if (r.ok) {
        router.refresh();
        setTimeout(() => {
          setOpen(false);
          reset();
        }, 1500);
      }
    });
  }

  if (versions.length === 0) {
    return (
      <button
        type="button"
        disabled
        className="inline-flex h-9 items-center rounded-md border border-border bg-muted/40 px-3 text-sm text-muted-foreground"
        title="No versions yet — tag a version first"
      >
        Force rewind
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-100"
      >
        <Undo2 className="h-4 w-4" />
        Force rewind
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-lg">
            <h3 className="text-base font-semibold text-foreground">
              Force rewind doc
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Appends a SYSTEM update that transforms state back to the chosen
              version. History is preserved.
            </p>

            <div className="mt-4 space-y-3 text-sm">
              <label className="flex flex-col gap-1">
                <span className="text-muted-foreground">Target version</span>
                <select
                  className="rounded-md border border-border bg-background px-2 py-1.5"
                  value={versionId}
                  onChange={(e) => setVersionId(e.target.value)}
                >
                  <option value="">— choose version —</option>
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} · {v.createdAt.slice(0, 19)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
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

              <label className="flex flex-col gap-1">
                <span className="text-muted-foreground">
                  Type <code className="font-mono text-foreground">REWIND</code>{" "}
                  to confirm
                </span>
                <input
                  type="text"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="rounded-md border border-border bg-background px-2 py-1.5 font-mono"
                />
              </label>

              {result && !result.ok ? (
                <div className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
                  {result.error}
                </div>
              ) : null}
              {result && result.ok ? (
                <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                  Rewound. Update id: {result.updateId ?? "(no-op)"}.
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  reset();
                }}
                className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-sm hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={handleSubmit}
                className="inline-flex h-9 items-center rounded-md bg-rose-600 px-3 text-sm font-medium text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
              >
                {pending ? "Rewinding…" : "Confirm rewind"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
