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

interface AdjustDialogProps {
  orgId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AdjustDialog({ orgId, open, onOpenChange }: AdjustDialogProps) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState<string>("");
  const [description, setDescription] = useState<string>("");

  const mutation = useMutation({
    mutationFn: async () => {
      const parsed = parseInt(amount, 10);
      const res = await fetch(`/api/admin/organizations/${orgId}/pool/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parsed,
          description: description.trim(),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to apply adjustment.");
      }
    },
    onSuccess: () => {
      void invalidateQueryKeys(queryClient, poolMutationInvalidationKeys(orgId));
      toast.success("Adjustment applied.");
      setAmount("");
      setDescription("");
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to apply adjustment.");
    },
  });

  function handleSubmit() {
    const parsed = parseInt(amount, 10);
    if (!Number.isFinite(parsed) || parsed === 0) {
      toast.error("Amount must be a non-zero integer.");
      return;
    }
    if (!description.trim()) {
      toast.error("Description is required.");
      return;
    }
    mutation.mutate();
  }

  const parsedAmount = parseInt(amount, 10);
  const isNegative = Number.isFinite(parsedAmount) && parsedAmount < 0;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Manual adjustment</AlertDialogTitle>
          <AlertDialogDescription>
            Enter a positive number to add credits to the pool, or a negative number to remove credits.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="adjust-amount">Amount (credits)</Label>
            <Input
              id="adjust-amount"
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 100 to add, -50 to remove"
            />
            {Number.isFinite(parsedAmount) && parsedAmount !== 0 ? (
              <p className="text-xs text-muted-foreground">
                {isNegative
                  ? `${Math.abs(parsedAmount).toLocaleString()} credits will be removed from the pool`
                  : `${parsedAmount.toLocaleString()} credits will be added to the pool`}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adjust-description">
              Description <span className="text-destructive">*</span>
            </Label>
            <Input
              id="adjust-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Reason for adjustment"
            />
          </div>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
          <Button
            onClick={handleSubmit}
            disabled={mutation.isPending}
            variant={isNegative ? "destructive" : "default"}
          >
            {mutation.isPending ? "Applying..." : "Apply adjustment"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
