"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminQueryKeys } from "@/lib/admin/api/query-keys";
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

type MemberCapDialogMember = {
  memberId: string;
  name: string | null;
  email: string | null;
  periodCreditsUsed: number;
  monthlyCapCredits: number | null;
};

interface MemberCapDialogProps {
  orgId: string;
  member: MemberCapDialogMember | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MemberCapDialog({ orgId, member, open, onOpenChange }: MemberCapDialogProps) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"capped" | "unlimited">(
    member?.monthlyCapCredits != null ? "capped" : "unlimited",
  );
  const [capValue, setCapValue] = useState<string>(
    member?.monthlyCapCredits != null ? String(member.monthlyCapCredits) : "100",
  );

  useEffect(() => {
    if (member) {
      setMode(member.monthlyCapCredits != null ? "capped" : "unlimited");
      setCapValue(member.monthlyCapCredits != null ? String(member.monthlyCapCredits) : "100");
    }
  }, [member]);

  const mutation = useMutation({
    mutationFn: async (monthlyCapCredits: number | null) => {
      if (!member) return;
      const res = await fetch(
        `/api/admin/organizations/${orgId}/members/${member.memberId}/cap`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ monthlyCapCredits }),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to update cap.");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.organizations.membersUsage(orgId),
      });
      toast.success("Member cap updated.");
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to update cap.");
    },
  });

  function handleSave() {
    if (mode === "unlimited") {
      mutation.mutate(null);
    } else {
      const parsed = parseInt(capValue, 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        toast.error("Cap must be a positive integer.");
        return;
      }
      mutation.mutate(parsed);
    }
  }

  const displayName = member?.name ?? member?.email ?? "Member";

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Edit cap for {displayName}</AlertDialogTitle>
          <AlertDialogDescription>
            Set a monthly credit cap or allow unlimited usage for this member.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {member ? (
          <div className="space-y-4 py-2">
            {/* Current usage */}
            <div className="rounded-lg border border-border bg-secondary/30 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Used this period: </span>
              <span className="font-medium text-foreground">
                {member.periodCreditsUsed.toLocaleString()} credits
              </span>
              {member.monthlyCapCredits != null ? (
                <span className="text-muted-foreground">
                  {" "}/ {member.monthlyCapCredits.toLocaleString()} cap
                </span>
              ) : null}
            </div>

            {/* Toggle */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setMode("capped")}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  mode === "capped"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/50"
                }`}
              >
                Capped
              </button>
              <button
                type="button"
                onClick={() => setMode("unlimited")}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  mode === "unlimited"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/50"
                }`}
              >
                Unlimited
              </button>
            </div>

            {mode === "capped" ? (
              <div className="space-y-1.5">
                <Label htmlFor="cap-value">Monthly cap (credits)</Label>
                <Input
                  id="cap-value"
                  type="number"
                  min={1}
                  value={capValue}
                  onChange={(e) => setCapValue(e.target.value)}
                  placeholder="100"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
          <Button onClick={handleSave} disabled={mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
