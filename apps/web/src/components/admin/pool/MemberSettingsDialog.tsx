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
import { Switch } from "@/components/ui/switch";

const MODULE_LABELS: Record<string, { label: string; defaultLimit: number }> = {
  cv_analysis: { label: "CV Analysis", defaultLimit: 8 },
  speech_session: { label: "Speech Coach", defaultLimit: 15 },
  ai_interview: { label: "AI Interview", defaultLimit: 8 },
  work_simulation: { label: "Work Simulation", defaultLimit: 8 },
  cv_builder_suggestion: { label: "CV Suggestions", defaultLimit: 50 },
  total: { label: "Cross-Module Total", defaultLimit: 30 },
};

type MemberSettingsDialogMember = {
  memberId: string;
  name: string | null;
  email: string | null;
  suspended: boolean;
  dailySessionLimitsOverride: Record<string, number> | null;
  maxConcurrentSessionsOverride: number | null;
};

interface MemberSettingsDialogProps {
  orgId: string;
  member: MemberSettingsDialogMember | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MemberSettingsDialog({
  orgId,
  member,
  open,
  onOpenChange,
}: MemberSettingsDialogProps) {
  const queryClient = useQueryClient();
  const [suspended, setSuspended] = useState(false);
  const [maxConcurrent, setMaxConcurrent] = useState("");
  const [limits, setLimits] = useState<Record<string, string>>({});

  useEffect(() => {
    if (member) {
      setSuspended(member.suspended);
      setMaxConcurrent(
        member.maxConcurrentSessionsOverride != null
          ? String(member.maxConcurrentSessionsOverride)
          : "",
      );
      const limitsMap: Record<string, string> = {};
      if (member.dailySessionLimitsOverride) {
        for (const [key, val] of Object.entries(member.dailySessionLimitsOverride)) {
          limitsMap[key] = String(val);
        }
      }
      setLimits(limitsMap);
    }
  }, [member]);

  const mutation = useMutation({
    mutationFn: async (payload: {
      suspended?: boolean;
      dailySessionLimitsOverride?: Record<string, number> | null;
      maxConcurrentSessionsOverride?: number | null;
    }) => {
      if (!member) return;
      const res = await fetch(
        `/api/admin/organizations/${orgId}/members/${member.memberId}/cap`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          (body as { error?: string })?.error ?? "Failed to update settings.",
        );
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.organizations.membersUsage(orgId),
      });
      toast.success("Member settings updated.");
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to update.");
    },
  });

  function handleSave() {
    const parsedLimits: Record<string, number> = {};
    let hasCustomLimits = false;
    for (const [key, val] of Object.entries(limits)) {
      const parsed = parseInt(val, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        parsedLimits[key] = parsed;
        hasCustomLimits = true;
      }
    }

    const parsedConcurrent = maxConcurrent
      ? parseInt(maxConcurrent, 10)
      : null;

    mutation.mutate({
      suspended,
      dailySessionLimitsOverride: hasCustomLimits ? parsedLimits : null,
      maxConcurrentSessionsOverride:
        parsedConcurrent !== null && Number.isFinite(parsedConcurrent)
          ? parsedConcurrent
          : null,
    });
  }

  const displayName = member?.name ?? member?.email ?? "Member";

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>Settings for {displayName}</AlertDialogTitle>
          <AlertDialogDescription>
            Configure rate limit overrides and suspension for this member.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {member ? (
          <div className="space-y-5 py-2">
            {/* Suspension toggle */}
            <div
              className={`flex items-center justify-between rounded-lg border px-4 py-3 transition-colors ${
                suspended
                  ? "border-red-200 bg-red-50"
                  : "border-border bg-muted/60"
              }`}
            >
              <div className="space-y-0.5">
                <p className={`text-sm font-semibold ${suspended ? "text-red-700" : "text-foreground"}`}>
                  {suspended ? "Member is currently suspended" : "Member is currently active"}
                </p>
                <p className={`text-xs ${suspended ? "text-red-600" : "text-muted-foreground"}`}>
                  {suspended
                    ? "All new sessions are blocked. Toggle to restore access."
                    : "Member has full access. Toggle to block all new sessions."}
                </p>
              </div>
              <Switch
                checked={suspended}
                onCheckedChange={setSuspended}
                className="data-[state=unchecked]:border-border data-[state=unchecked]:bg-input shadow-sm"
              />
            </div>

            {/* Max concurrent sessions */}
            <div className="space-y-1.5">
              <Label htmlFor="member-concurrent">
                Max concurrent sessions override
              </Label>
              <Input
                id="member-concurrent"
                type="number"
                min={0}
                value={maxConcurrent}
                onChange={(e) => setMaxConcurrent(e.target.value)}
                placeholder="Use org default"
                className="w-40 bg-background shadow-sm"
              />
              <p className="text-xs text-muted-foreground">
                Leave blank to use the organization default.
              </p>
            </div>

            {/* Per-module rate limit overrides */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">
                Daily session limit overrides
              </p>
              <p className="text-xs text-muted-foreground">
                Leave blank to use organization defaults.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(MODULE_LABELS).map(
                  ([key, { label, defaultLimit }]) => (
                    <div key={key} className="space-y-0.5">
                      <Label htmlFor={`member-limit-${key}`} className="text-xs">
                        {label}
                      </Label>
                      <Input
                        id={`member-limit-${key}`}
                        type="number"
                        min={0}
                        placeholder={`${defaultLimit}`}
                        value={limits[key] ?? ""}
                        onChange={(e) =>
                          setLimits((prev) => ({
                            ...prev,
                            [key]: e.target.value,
                          }))
                        }
                        className="h-8 bg-background text-sm shadow-sm"
                      />
                    </div>
                  ),
                )}
              </div>
            </div>
          </div>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <Button onClick={handleSave} disabled={mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
