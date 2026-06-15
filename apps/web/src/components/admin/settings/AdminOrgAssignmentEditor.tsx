"use client";

import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminApi } from "@/lib/admin/api/client";
import { adminMutationInvalidationKeys, invalidateQueryKeys } from "@/lib/admin/api/invalidation";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";

import type { AdminOrgAssignmentEditorProps } from "./types";

export function AdminOrgAssignmentEditor({ adminId, assignedOrgCount }: AdminOrgAssignmentEditorProps) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const orgsQuery = useQuery({
    queryKey: adminQueryKeys.organizations.list({ page: 1, pageSize: 100 }),
    queryFn: () => {
      const params = new URLSearchParams({ page: "1", pageSize: "100" });
      return adminApi.organizations(params);
    },
    enabled: open,
    staleTime: 30_000,
  });

  const assignmentsQuery = useQuery({
    queryKey: adminQueryKeys.admins.assignments(adminId),
    queryFn: () => adminApi.adminAssignments(adminId),
    enabled: open,
    staleTime: 30_000,
  });

  const [selected, setSelected] = useState<Set<string>>(new Set());

  const isLoading = orgsQuery.isPending || assignmentsQuery.isPending;

  const currentAssigned = new Set(
    assignmentsQuery.data?.data.map((a) => a.organizationId) ?? [],
  );

  useEffect(() => {
    if (open && assignmentsQuery.data) {
      setSelected(new Set(assignmentsQuery.data.data.map((a) => a.organizationId)));
    }
  }, [open, assignmentsQuery.data]);

  const isDirty =
    selected.size !== currentAssigned.size ||
    [...selected].some((id) => !currentAssigned.has(id));

  function handleOpenChange(next: boolean) {
    setOpen(next);
  }

  const mutation = useMutation({
    mutationFn: async (organizationIds: string[]) => {
      const res = await fetch(`/api/admin/admins/${adminId}/assignments`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationIds }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to update assignments.");
      }
    },
    onSuccess: () => {
      void invalidateQueryKeys(queryClient, adminMutationInvalidationKeys(adminId));
      toast.success("Org assignments updated.");
      setOpen(false);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to update assignments.");
    },
  });

  return (
    <>
      <Button variant="ghost" size="sm" sound="swoosh" onClick={() => handleOpenChange(true)}>
        {assignedOrgCount} org{assignedOrgCount !== 1 ? "s" : ""}
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Organizations</DialogTitle>
            <DialogDescription>
              Select which organizations this admin can access.
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-72">
            {isLoading ? (
              <div className="space-y-2 py-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-6 w-full" />
                ))}
              </div>
            ) : (
              <div className="space-y-2 py-2">
                {(orgsQuery.data?.organizations ?? []).map((org) => (
                  <label
                    key={org.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-muted"
                  >
                    <Checkbox
                      checked={selected.has(org.id)}
                      onCheckedChange={(checked) => {
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (checked) next.add(org.id);
                          else next.delete(org.id);
                          return next;
                        });
                      }}
                    />
                    <span className="text-sm">{org.name}</span>
                  </label>
                ))}
              </div>
            )}
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" sound="swoosh" onClick={() => setOpen(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button
              onClick={() => mutation.mutate(Array.from(selected))}
              disabled={mutation.isPending || isLoading || !isDirty}
            >
              {mutation.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
