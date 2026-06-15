"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import type { AdminOrganizationDetailResponse } from "@/lib/admin/api/schemas";

const MODULE_LABELS: Record<string, { label: string; defaultLimit: number }> = {
  cv_analysis: { label: "CV Analysis", defaultLimit: 8 },
  speech_session: { label: "Speech Coach", defaultLimit: 15 },
  ai_interview: { label: "AI Interview", defaultLimit: 8 },
  work_simulation: { label: "Work Simulation", defaultLimit: 8 },
  cv_builder_suggestion: { label: "CV Suggestions", defaultLimit: 50 },
  total: { label: "Cross-Module Total", defaultLimit: 30 },
};

interface RateLimitsTabProps {
  orgId: string;
}

function RateLimitsForm({
  orgId,
  organization,
}: {
  orgId: string;
  organization: AdminOrganizationDetailResponse["organization"];
}) {
  const queryClient = useQueryClient();
  const [requestError, setRequestError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (payload: {
      dailySessionLimits: Record<string, number> | null;
      maxConcurrentSessions: number;
    }) => {
      const res = await fetch(`/api/admin/organizations/${orgId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to save.");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.organizations.detail(orgId),
      });
      toast.success("Rate limits saved.");
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "Failed to save.";
      setRequestError(message);
      toast.error(message);
    },
  });

  const form = useForm({
    defaultValues: {
      limits: Object.fromEntries(
        Object.keys(MODULE_LABELS).map((key) => [
          key,
          organization.dailySessionLimits?.[key]?.toString() ?? "",
        ]),
      ) as Record<string, string>,
      maxConcurrentSessions: String(organization.maxConcurrentSessions),
    },
    onSubmit: async ({ value }) => {
      setRequestError(null);
      const limits: Record<string, number> = {};
      let hasCustom = false;

      for (const [key, val] of Object.entries(value.limits)) {
        const parsed = parseInt(val, 10);
        if (Number.isFinite(parsed) && parsed > 0) {
          limits[key] = parsed;
          hasCustom = true;
        }
      }

      mutation.mutate({
        dailySessionLimits: hasCustom ? limits : null,
        maxConcurrentSessions: Math.max(0, parseInt(value.maxConcurrentSessions, 10) || 1),
      });
    },
  });

  return (
    <div className="pt-4">
      <Card className="rounded-xl border border-border bg-white shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldIcon className="size-5 text-primary" />
            <CardTitle>Rate Limits</CardTitle>
          </div>
          <CardDescription>
            Configure daily session limits per module. Leave blank to use system defaults.
            Students never see these limits. They only see soft practice-availability guidance.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-6"
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit();
            }}
            noValidate
          >
            <div className="space-y-3">
              <h4 className="text-sm font-medium text-foreground">Daily Session Limits</h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(MODULE_LABELS).map(([key, { label, defaultLimit }]) => (
                  <form.Field key={key} name={`limits.${key}`}>
                    {(field) => (
                      <div className="space-y-1">
                        <Label htmlFor={`limit-${key}`} className="text-xs">
                          {label}
                        </Label>
                        <Input
                          id={`limit-${key}`}
                          type="number"
                          min={0}
                          placeholder={`${defaultLimit} (default)`}
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.target.value)}
                          className="h-9"
                        />
                      </div>
                    )}
                  </form.Field>
                ))}
              </div>
              {organization.dailySessionLimits === null && (
                <p className="text-xs text-muted-foreground">
                  All modules are using system defaults.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="max-concurrent" className="text-sm font-medium">
                Max Concurrent Sessions
              </Label>
              <form.Field name="maxConcurrentSessions">
                {(field) => (
                  <Input
                    id="max-concurrent"
                    type="number"
                    min={0}
                    placeholder="1 (default)"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    className="w-32"
                  />
                )}
              </form.Field>
              <p className="text-xs text-muted-foreground">
                0 = unlimited. Limits how many practice sessions a student can run simultaneously.
              </p>
            </div>

            {requestError && <p className="text-sm text-destructive">{requestError}</p>}

            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving..." : "Save rate limits"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export function RateLimitsTab({ orgId }: RateLimitsTabProps) {
  const query = useQuery({
    queryKey: adminQueryKeys.organizations.detail(orgId),
    queryFn: () => adminApi.organizationDetail(orgId),
    staleTime: 60_000,
  });

  if (query.isPending) {
    return (
      <div className="space-y-4 pt-4">
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <p className="pt-4 text-sm text-muted-foreground">Unable to load rate limit settings.</p>
    );
  }

  return (
    <RateLimitsForm
      key={`rate-limits-${query.data.organization.updatedAt}`}
      orgId={orgId}
      organization={query.data.organization}
    />
  );
}
