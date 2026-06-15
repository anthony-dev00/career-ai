"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface UnsubscribeConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templateName: string;
  classCount: number;
  onConfirm: () => void;
  pending: boolean;
}

export function UnsubscribeConfirmDialog({
  open,
  onOpenChange,
  templateName,
  classCount,
  onConfirm,
  pending,
}: UnsubscribeConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!pending) onOpenChange(v); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Unsubscribe from {templateName}?</DialogTitle>
          <DialogDescription>
            {classCount > 0
              ? `${classCount} ${classCount === 1 ? "class is" : "classes are"} currently using this curriculum. Existing classes will keep their curriculum, but new classes will no longer be able to select this template.`
              : "No classes are currently using this curriculum. New classes will no longer be able to select it."}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button type="button" variant="outline" sound="swoosh" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending ? "Unsubscribing..." : "Unsubscribe"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
