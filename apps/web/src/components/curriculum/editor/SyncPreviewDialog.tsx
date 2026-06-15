"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CurriculumViewer } from "@/components/curriculum/editor/CurriculumViewer";

export type SyncUpstreamSource = "org" | "master" | null;

/** Which operation the dialog is driving.
 *  - `sync`  → append upstream content on top of downstream as a SYSTEM
 *    update (preserves local edit history).
 *  - `reset` → discard downstream entirely; reads fall back to the
 *    previewed upstream. Destructive. */
export type SyncPreviewMode = "sync" | "reset";

interface SyncPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: SyncPreviewMode;
  currentPlate: unknown[];
  upstreamPlate: unknown[] | null;
  upstreamSource: SyncUpstreamSource;
  /** `class` = teacher editor replacing their class copy.
   *  `org`   = org admin editor replacing the org overlay. */
  editScope: "class" | "org";
  isLoadingPreview: boolean;
  isApplying: boolean;
  onApply: () => void;
}

function sourceLabel(source: SyncUpstreamSource): string {
  if (source === "org") return "organization overlay";
  if (source === "master") return "master";
  return "upstream";
}

export function SyncPreviewDialog({
  open,
  onOpenChange,
  mode,
  currentPlate,
  upstreamPlate,
  upstreamSource,
  editScope,
  isLoadingPreview,
  isApplying,
  onApply,
}: SyncPreviewDialogProps) {
  const mineLabel =
    editScope === "org" ? "Current organization overlay" : "Your class copy";
  const upstreamLabelText = `Upstream · ${sourceLabel(upstreamSource)}`;

  const dialogTitle =
    mode === "reset"
      ? "Preview reset to upstream"
      : "Preview sync from upstream";
  const dialogDescription =
    mode === "reset"
      ? "After reset, your current content is discarded and reads fall back to the upstream version shown on the right. Local edit history is deleted. This cannot be undone."
      : "Applying the sync replaces your content wholesale; your local edit history is preserved as one new entry in the update log.";
  const applyLabel = mode === "reset" ? "Reset to upstream" : "Apply upstream";
  const mineHint =
    mode === "reset"
      ? "Will be deleted if you reset."
      : "Will be discarded if you apply.";
  const upstreamHint =
    mode === "reset"
      ? "What reads will fall back to after reset."
      : "Will replace your content.";

  // Cmd/Ctrl-Enter to confirm. Respect current button-disabled state.
  const canApply = !isApplying && !isLoadingPreview && !!upstreamPlate;
  useEffect(() => {
    if (!open) return;
    function handler(e: KeyboardEvent) {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canApply) {
        e.preventDefault();
        onApply();
      }
    }
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, canApply, onApply]);

  const applyVariant = mode === "reset" ? "destructive" : "default";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh] flex flex-col gap-4 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6">
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-hidden px-6">
          <div className="grid h-full grid-cols-1 gap-4 overflow-hidden md:grid-cols-2">
            <section className="flex min-h-0 flex-col rounded-lg border border-border bg-background">
              <header className="border-b border-border bg-muted/40 px-3 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-foreground">
                  {mineLabel}
                </p>
                <p className="text-xs text-muted-foreground">{mineHint}</p>
              </header>
              <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
                <CurriculumViewer content={currentPlate} />
              </div>
            </section>

            <section className="flex min-h-0 flex-col rounded-lg border border-border bg-background">
              <header className="border-b border-border bg-muted/40 px-3 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-foreground">
                  {upstreamLabelText}
                </p>
                <p className="text-xs text-muted-foreground">{upstreamHint}</p>
              </header>
              <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
                {isLoadingPreview ? (
                  <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading upstream…
                  </div>
                ) : upstreamPlate ? (
                  <CurriculumViewer content={upstreamPlate} />
                ) : (
                  <p className="text-sm italic text-muted-foreground">
                    Upstream content unavailable.
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>

        <DialogFooter className="border-t border-border bg-muted/20 px-6 py-4">
          <Button
            type="button"
            variant="outline"
            sound="swoosh"
            onClick={() => onOpenChange(false)}
            disabled={isApplying}
          >
            {mode === "reset" ? "Keep mine" : "Cancel"}
          </Button>
          <Button
            type="button"
            variant={applyVariant}
            onClick={onApply}
            disabled={!canApply}
            title="Cmd/Ctrl + Enter"
          >
            {isApplying ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            {applyLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default SyncPreviewDialog;
