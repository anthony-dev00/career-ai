"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  renameDocVersion,
  type RenameVersionResult,
} from "@/app/admin/curriculum/docs/[docId]/actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface RenameVersionButtonProps {
  docId: string;
  versionId: string;
  currentName: string;
}

/**
 * Small inline button that opens a dialog to rename an existing
 * `CurriculumDocVersion`. Uses the shared `<Dialog>` primitive so we
 * get focus-trap, ESC close, and aria labels for free.
 *
 * Zero-cost operation — just updates the pointer row's name. Fails
 * with `name_taken` when colliding with another version on the same
 * (docId, branchId) lane.
 */
export function RenameVersionButton({
  docId,
  versionId,
  currentName,
}: RenameVersionButtonProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(currentName);
  const [result, setResult] = useState<RenameVersionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const canSubmit =
    name.trim().length >= 1 && name.trim() !== currentName && !pending;

  function handleOpenChange(next: boolean) {
    if (!next) {
      setName(currentName);
      setResult(null);
    } else {
      setName(currentName);
      setResult(null);
    }
    setOpen(next);
  }

  function submit() {
    setResult(null);
    startTransition(async () => {
      const r = await renameDocVersion(docId, versionId, name);
      setResult(r);
      if (r.ok) {
        router.refresh();
        setTimeout(() => setOpen(false), 900);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs text-primary underline underline-offset-2"
      >
        Rename
      </button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename version</DialogTitle>
            <DialogDescription>
              Current: <code className="font-mono">{currentName}</code>.
              Renaming is a zero-cost pointer update — history is untouched.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">New name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                pattern="[A-Za-z0-9._-]+"
                className="rounded-md border border-border bg-background px-2 py-1.5 font-mono"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canSubmit) {
                    e.preventDefault();
                    submit();
                  }
                }}
              />
              <span className="text-xs text-muted-foreground">
                Alphanumeric, dots/underscores/hyphens only. No spaces.
              </span>
            </label>

            {result && !result.ok ? (
              <div className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
                {result.error}
              </div>
            ) : null}
            {result && result.ok ? (
              <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                Renamed.
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              sound="swoosh"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!canSubmit}
              onClick={submit}
            >
              {pending ? "Renaming…" : "Rename"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
