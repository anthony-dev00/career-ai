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
import { AlertTriangle } from "lucide-react";

import type { MemberRow } from "./MembersClient";

interface RemoveConfirmDialogProps {
  member: MemberRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  loading: boolean;
}

export function RemoveConfirmDialog({
  member,
  open,
  onOpenChange,
  onConfirm,
  loading,
}: RemoveConfirmDialogProps) {
  if (!member) return null;

  const enrollmentCount = member.enrollmentCount ?? 0;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10">
              <AlertTriangle className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <AlertDialogTitle>Remove {member.name ?? member.email}?</AlertDialogTitle>
              <AlertDialogDescription className="text-sm text-muted-foreground">
                {member.email} &middot; {member.role === "ORG_ADMIN" ? "Org Admin" : member.role === "TEACHER" ? "Teacher" : "Student"}
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>

        <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
          <p className="font-semibold mb-2">This action will:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Set member status to <strong>Removed</strong></li>
            {enrollmentCount > 0 && (
              <li>
                Deactivate enrollment in <strong>{enrollmentCount} class{enrollmentCount !== 1 ? "es" : ""}</strong>
              </li>
            )}
            <li>Revoke all platform access</li>
          </ul>
        </div>

        <p className="text-sm text-muted-foreground">
          This cannot be undone. The member&apos;s history will be preserved in the audit log.
        </p>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={loading}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {loading ? "Removing..." : "Remove Member"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
