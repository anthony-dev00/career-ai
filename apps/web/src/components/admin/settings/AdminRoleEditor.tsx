"use client";

import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminMutationInvalidationKeys, invalidateQueryKeys } from "@/lib/admin/api/invalidation";
import { NativeSelect } from "@/components/ui/native-select";

import { ROLE_LABELS } from "./constants";
import type { AdminRoleEditorProps } from "./types";
import type { AdminListItem } from "@/lib/admin/api/schemas";

const ALL_ROLES: AdminListItem["role"][] = [
  "OWNER",
  "ADMIN",
  "CONTENT_MANAGER",
  "ACCOUNT_MANAGER",
  "SUPPORT",
];

export function AdminRoleEditor({ adminId, currentRole, disabled }: AdminRoleEditorProps) {
  const queryClient = useQueryClient();
  const [role, setRole] = useState(currentRole);

  useEffect(() => {
    setRole(currentRole);
  }, [currentRole]);

  const mutation = useMutation({
    mutationFn: async (nextRole: AdminListItem["role"]) => {
      const res = await fetch(`/api/admin/admins/${adminId}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to update role.");
      }
    },
    onSuccess: () => {
      void invalidateQueryKeys(queryClient, adminMutationInvalidationKeys(adminId));
      toast.success("Role updated.");
    },
    onError: (error) => {
      setRole(currentRole);
      toast.error(error instanceof Error ? error.message : "Failed to update role.");
    },
  });

  return (
    <NativeSelect
      value={role}
      onChange={(e) => {
        const newRole = e.target.value as AdminListItem["role"];
        if (newRole !== role) {
          setRole(newRole);
          mutation.mutate(newRole);
        }
      }}
      disabled={disabled || mutation.isPending}
      className="w-40"
    >
      {ALL_ROLES.map((role) => (
        <option key={role} value={role}>
          {ROLE_LABELS[role]}
        </option>
      ))}
    </NativeSelect>
  );
}
