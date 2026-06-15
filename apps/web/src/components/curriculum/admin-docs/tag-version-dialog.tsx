"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  tagDocVersion,
  type TagVersionResult,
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
import { Tag } from "lucide-react";

interface TagVersionDialogProps {
  docId: string;
}

export function TagVersionDialog({ docId }: TagVersionDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [result, setResult] = useState<TagVersionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function reset() {
    setName("");
    setSummary("");
    setResult(null);
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset();
    setOpen(next);
  }

  const canSubmit = name.trim().length >= 1 && !pending;

  function submit() {
    setResult(null);
    startTransition(async () => {
      const r = await tagDocVersion(docId, name, summary);
      setResult(r);
      if (r.ok) {
        router.refresh();
        setTimeout(() => {
          setOpen(false);
          reset();
        }, 1200);
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        sound="swoosh"
        onClick={() => setOpen(true)}
        className="gap-1.5"
      >
        <Tag className="h-4 w-4" />
        Tag version
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tag current state as a named version</DialogTitle>
            <DialogDescription>
              Zero-copy — stores a pointer to the current state vector so
              you can rewind here later without keeping a full snapshot.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">
                Version name (e.g. <code>v1.0.0-baseline</code>)
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="v1.0.0-baseline"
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

            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">Summary (optional)</span>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="What's interesting about this state?"
                className="rounded-md border border-border bg-background px-2 py-1.5"
              />
            </label>

            {result && !result.ok ? (
              <div className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
                {result.error}
              </div>
            ) : null}
            {result && result.ok ? (
              <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                Tagged. Version id: {result.versionId ?? "?"}.
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              sound="swoosh"
              onClick={() => {
                setOpen(false);
                reset();
              }}
            >
              Cancel
            </Button>
            <Button type="button" disabled={!canSubmit} onClick={submit}>
              {pending ? "Tagging…" : "Tag version"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
