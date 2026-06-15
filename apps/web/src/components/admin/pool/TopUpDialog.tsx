"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  invalidateQueryKeys,
  poolMutationInvalidationKeys,
} from "@/lib/admin/api/invalidation";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface TopUpDialogProps {
  orgId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TopUpDialog({ orgId, open, onOpenChange }: TopUpDialogProps) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState<string>("");
  const [description, setDescription] = useState<string>("");

  const mutation = useMutation({
    mutationFn: async () => {
      const parsed = parseInt(amount, 10);
      const res = await fetch(`/api/admin/organizations/${orgId}/pool/top-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parsed,
          description: description.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to apply top-up.");
      }
    },
    onSuccess: () => {
      void invalidateQueryKeys(queryClient, poolMutationInvalidationKeys(orgId));
      toast.success("Bonus credits added.");
      setAmount("");
      setDescription("");
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to apply top-up.");
    },
  });

  function handleSubmit() {
    const parsed = parseInt(amount, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Amount must be a positive integer.");
      return;
    }
    mutation.mutate();
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Add bonus credits</AlertDialogTitle>
          <AlertDialogDescription>
            Bonus credits are added on top of the monthly pool and do not reset at the end of the period.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="topup-amount">Amount (credits)</Label>
            <Input
              id="topup-amount"
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 500"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="topup-description">
              Description{" "}
              <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Input
              id="topup-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Q2 bonus allocation"
            />
          </div>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
          <Button onClick={handleSubmit} disabled={mutation.isPending}>
            {mutation.isPending ? "Applying..." : "Add credits"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
