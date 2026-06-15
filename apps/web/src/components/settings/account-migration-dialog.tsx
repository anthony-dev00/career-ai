"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface AccountMigrationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgName: string;
  personalEmail: string;
  migrating: boolean;
  onConfirm: () => void;
}

export function AccountMigrationDialog({
  open,
  onOpenChange,
  orgName,
  personalEmail,
  migrating,
  onConfirm,
}: AccountMigrationDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave organization?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently remove you from{" "}
            <span className="font-semibold">{orgName}</span>. Your account
            email will be updated to{" "}
            <span className="font-mono text-foreground">{personalEmail}</span>.
            Your personal data (session history, analyses, etc.) will be
            preserved. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={migrating}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={migrating}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {migrating ? "Leaving..." : "Confirm & Leave"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
