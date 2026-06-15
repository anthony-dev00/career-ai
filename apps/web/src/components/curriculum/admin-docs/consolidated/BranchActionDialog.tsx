"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  GitMerge,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  abandonBranch,
  mergeBranchToMain,
  runRegenerationOnBranch,
  type AbandonBranchResult,
  type MergeBranchResult,
  type RunBranchRegenResult,
} from "@/app/admin/curriculum/docs/[docId]/actions";
import type { BranchRow } from "./types";

export type BranchActionKind = "merge" | "abandon" | "regen";

interface BranchActionDialogProps {
  docId: string;
  branch: BranchRow;
  kind: BranchActionKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const COPY: Record<
  BranchActionKind,
  {
    title: (name: string) => string;
    description: string;
    inputLabel: string;
    inputPlaceholder: string;
    confirmLabel: string;
    confirmIcon: React.ComponentType<{ className?: string }>;
    confirmVariant: "default" | "destructive";
    minLength: number;
  }
> = {
  merge: {
    title: (name) => `Merge ${name} into main`,
    description:
      "Materializes the branch's current state and appends it as an AI_WHOLESALE update on main. The branch will be marked Merged; its update history stays in the audit log.",
    inputLabel: "Merge note (optional)",
    inputPlaceholder: "Short summary of the change — shown in the audit log…",
    confirmLabel: "Confirm merge",
    confirmIcon: GitMerge,
    confirmVariant: "default",
    minLength: 0,
  },
  abandon: {
    title: (name) => `Abandon ${name}`,
    description:
      "Marks the branch Abandoned. Its updates stay in the database for audit. Cannot be re-opened.",
    inputLabel: "Reason (optional)",
    inputPlaceholder: "Why is this branch being abandoned?",
    confirmLabel: "Abandon branch",
    confirmIcon: Trash2,
    confirmVariant: "destructive",
    minLength: 0,
  },
  regen: {
    title: (name) => `Run AI regen on ${name}`,
    description:
      "Invokes the curriculum lesson-writer agent against this branch. The new content is appended to the branch only — main stays untouched until you merge.",
    inputLabel: "Prompt / instruction",
    inputPlaceholder:
      "What should the model change? (e.g. 'Rewrite the introduction in a more conversational tone')",
    confirmLabel: "Run regen",
    confirmIcon: Sparkles,
    confirmVariant: "default",
    minLength: 3,
  },
};

export function BranchActionDialog({
  docId,
  branch,
  kind,
  open,
  onOpenChange,
}: BranchActionDialogProps) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [result, setResult] = useState<
    MergeBranchResult | AbandonBranchResult | RunBranchRegenResult | null
  >(null);
  const [pending, startTransition] = useTransition();
  const copy = COPY[kind];
  const ConfirmIcon = copy.confirmIcon;

  const handleConfirm = () => {
    setResult(null);
    startTransition(async () => {
      let r:
        | MergeBranchResult
        | AbandonBranchResult
        | RunBranchRegenResult;
      if (kind === "merge") {
        r = await mergeBranchToMain(docId, branch.id, note);
      } else if (kind === "abandon") {
        r = await abandonBranch(docId, branch.id, note);
      } else {
        r = await runRegenerationOnBranch(docId, branch.id, note);
      }
      setResult(r);
      if (r.ok) {
        router.refresh();
        setTimeout(() => onOpenChange(false), 1200);
      }
    });
  };

  const canConfirm = note.trim().length >= copy.minLength && !pending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ConfirmIcon className="h-5 w-5 text-muted-foreground" />
            <span>{copy.title(branch.name)}</span>
          </DialogTitle>
          <DialogDescription className="pt-1 text-sm">
            {copy.description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="branch-action-note" className="text-sm">
            {copy.inputLabel}
          </Label>
          <Textarea
            id="branch-action-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            placeholder={copy.inputPlaceholder}
            className="resize-none text-sm"
          />
          {kind === "regen" && note.trim().length > 0 && note.trim().length < 3 ? (
            <p className="text-xs text-muted-foreground">
              At least 3 characters required.
            </p>
          ) : null}
        </div>

        {result && !result.ok ? (
          <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{result.error}</span>
          </div>
        ) : null}
        {result && result.ok ? (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            Done.
            {"updateId" in result && result.updateId
              ? ` Update ${result.updateId.slice(0, 12)}…`
              : ""}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className={cn(
              "gap-1.5",
              copy.confirmVariant === "destructive" &&
                "bg-rose-600 text-white hover:bg-rose-700",
            )}
          >
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ConfirmIcon className="h-4 w-4" />
            )}
            {pending ? "Working…" : copy.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
