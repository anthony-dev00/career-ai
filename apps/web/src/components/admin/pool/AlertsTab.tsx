"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangleIcon,
  BellIcon,
  CheckCircleIcon,
  InfoIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";

type Alert = {
  id: string;
  alertType: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  status: "ACTIVE" | "DISMISSED" | "RESOLVED";
  title: string;
  message: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  dismissedAt: string | null;
  resolvedAt: string | null;
};

type AlertsResponse = {
  alerts: Alert[];
};

const SEVERITY_STYLES: Record<
  string,
  { bg: string; text: string; icon: typeof InfoIcon }
> = {
  INFO: { bg: "bg-blue-100", text: "text-blue-700", icon: InfoIcon },
  WARNING: {
    bg: "bg-amber-100",
    text: "text-amber-700",
    icon: AlertTriangleIcon,
  },
  CRITICAL: {
    bg: "bg-red-100",
    text: "text-red-700",
    icon: AlertTriangleIcon,
  },
};

const STATUS_STYLES: Record<string, { bg: string; text: string }> = {
  ACTIVE: { bg: "bg-primary/10", text: "text-primary" },
  DISMISSED: { bg: "bg-secondary/30", text: "text-muted-foreground" },
  RESOLVED: { bg: "bg-emerald-100", text: "text-emerald-700" },
};

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

interface AlertsTabProps {
  orgId: string;
}

export function AlertsTab({ orgId }: AlertsTabProps) {
  const queryClient = useQueryClient();

  const query = useQuery<AlertsResponse>({
    queryKey: adminQueryKeys.organizations.alerts(orgId),
    queryFn: async () => {
      const res = await fetch(
        `/api/admin/organizations/${orgId}/alerts`,
      );
      if (!res.ok) throw new Error("Failed to load alerts.");
      return res.json() as Promise<AlertsResponse>;
    },
    staleTime: 30_000,
  });

  const dismissMutation = useMutation({
    mutationFn: async (alertId: string) => {
      const res = await fetch(
        `/api/admin/organizations/${orgId}/alerts`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ alertId }),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          (body as { error?: string })?.error ?? "Failed to dismiss.",
        );
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.organizations.alerts(orgId),
      });
      toast.success("Alert dismissed.");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Failed to dismiss alert.",
      );
    },
  });

  if (query.isPending) {
    return (
      <div className="space-y-3 pt-4">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <p className="pt-4 text-sm text-muted-foreground">
        Unable to load alerts.
      </p>
    );
  }

  const { alerts } = query.data;
  const activeAlerts = alerts.filter((a) => a.status === "ACTIVE");
  const pastAlerts = alerts.filter((a) => a.status !== "ACTIVE");

  return (
    <div className="space-y-6 pt-4">
      {/* Active alerts */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <BellIcon className="size-4 text-primary" />
          <h3 className="text-sm font-medium text-foreground">
            Active Alerts ({activeAlerts.length})
          </h3>
        </div>

        {activeAlerts.length === 0 ? (
          <Card className="rounded-xl border border-border bg-white shadow-sm">
            <CardContent className="py-8">
              <Empty>
                <CheckCircleIcon className="mx-auto mb-2 size-8 text-emerald-500" />
                No active alerts. Everything looks healthy.
              </Empty>
            </CardContent>
          </Card>
        ) : (
          activeAlerts.map((alert) => {
            const severity =
              SEVERITY_STYLES[alert.severity] ?? SEVERITY_STYLES.INFO;
            const SeverityIcon = severity.icon;

            return (
              <Card
                key={alert.id}
                className="rounded-xl border border-border bg-white shadow-sm"
              >
                <CardContent className="flex items-start gap-3 py-4">
                  <div
                    className={`mt-0.5 rounded-full p-1.5 ${severity.bg}`}
                  >
                    <SeverityIcon className={`size-4 ${severity.text}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-foreground">
                        {alert.title}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${severity.bg} ${severity.text}`}
                      >
                        {alert.severity}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {alert.message}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {formatRelativeTime(alert.createdAt)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => dismissMutation.mutate(alert.id)}
                    disabled={dismissMutation.isPending}
                    className="shrink-0"
                  >
                    <XIcon className="size-4" />
                    <span className="sr-only">Dismiss</span>
                  </Button>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Past alerts (dismissed/resolved) */}
      {pastAlerts.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">
            Past Alerts ({pastAlerts.length})
          </h3>
          <div className="space-y-2">
            {pastAlerts.slice(0, 20).map((alert) => {
              const status =
                STATUS_STYLES[alert.status] ?? STATUS_STYLES.DISMISSED;
              return (
                <div
                  key={alert.id}
                  className="flex items-center gap-3 rounded-lg border border-border bg-secondary/10 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-muted-foreground">
                      {alert.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatRelativeTime(alert.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${status.bg} ${status.text}`}
                  >
                    {alert.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
