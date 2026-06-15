"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminMutationInvalidationKeys, invalidateQueryKeys } from "@/lib/admin/api/invalidation";
import { Button } from "@/components/ui/button";

import type { AdminDeactivateButtonProps } from "./types";

export function AdminDeactivateButton({ adminId, status, role: _role, disabled }: AdminDeactivateButtonProps) {
  const queryClient = useQueryClient();
  const isActive = status === "ACTIVE";

  const mutation = useMutation({
    mutationFn: async () => {
      const newStatus = isActive ? "DEACTIVATED" : "ACTIVE";
      const res = await fetch(`/api/admin/admins/${adminId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to update status.");
      }
    },
    onSuccess: () => {
      void invalidateQueryKeys(queryClient, adminMutationInvalidationKeys(adminId));
      toast.success(isActive ? "Admin deactivated." : "Admin reactivated.");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to update status.");
    },
  });

  return (
    <Button
      variant={isActive ? "destructive" : "outline"}
      size="sm"
      disabled={disabled || mutation.isPending}
      onClick={() => mutation.mutate()}
    >
      {mutation.isPending
        ? isActive
          ? "Deactivating…"
          : "Reactivating…"
        : isActive
          ? "Deactivate"
          : "Reactivate"}
    </Button>
  );
}
