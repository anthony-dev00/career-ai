"use client";

import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export interface TourExitGuardProps {
  open: boolean;
  onContinue: () => void;
  onRemindLater: () => void;
}

/**
 * Confirmation modal shown when a user attempts to close the guided tour.
 * The tour cannot be silently dismissed: the user must explicitly choose to
 * either continue or pause for later (which still requires finishing
 * eventually — there is no "skip permanently" affordance).
 *
 * Esc is treated as "Remind me later" rather than swallowed, so keyboard-only
 * users have a path out of the dialog (per ARIA APG / WCAG 2.1.1).
 * Pointer-down-outside is still blocked so a stray click can't dismiss the
 * tour without an explicit choice.
 *
 * Renders with z-index above the Joyride overlay (z-index: 10000) so the
 * dialog remains visible and interactive while the tour backdrop is shown.
 */
export function TourExitGuard({ open, onContinue, onRemindLater }: TourExitGuardProps) {
  if (!open) return null;
  return (
    <AlertDialog open={open}>
      <AlertDialogPortal>
        <AlertDialogOverlay className="z-[10001]" />
        <AlertDialogPrimitive.Content
          className="accessibility-menu-ignore-contrast fixed inset-4 z-[10001] m-auto grid h-fit w-full max-w-md gap-4 rounded-lg border border-slate-200 bg-white p-6 text-slate-900 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
          {...({
            onPointerDownOutside: (e: Event) => e.preventDefault(),
            onEscapeKeyDown: (e: KeyboardEvent) => {
              e.preventDefault();
              onRemindLater();
            },
          } as Record<string, unknown>)}
          data-testid="tour-exit-guard"
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              Hold on — your guided tour isn&apos;t finished
            </AlertDialogTitle>
            <AlertDialogDescription>
              Finish the tour to make sure you don&apos;t miss any important steps.
              You can come back to it later if you need to.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={onRemindLater} data-testid="tour-exit-remind">
              Remind me later
            </AlertDialogCancel>
            <AlertDialogAction onClick={onContinue} data-testid="tour-exit-continue">
              Continue Tour
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogPrimitive.Content>
      </AlertDialogPortal>
    </AlertDialog>
  );
}
