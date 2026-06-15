"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  CircleAlert,
  CircleDashed,
  Info,
  Wifi,
  WifiOff,
} from "lucide-react";
import type {
  AdminWorkSimulationGenerationBatch,
  AdminWorkSimulationGenerationItem,
  AdminWorkSimulationStreamEvent,
} from "@thorneai/types";
import { toast } from "sonner";

import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Progress } from "@/components/ui/progress";
import { getSceneTypeIcon } from "@/components/simulation/shared/SceneTypeBadge";

type FeedEntry = {
  id: string;
  text: string;
  timestamp: string;
  sceneType?: "DESCRIPTION" | "CHOICE" | "CLASSIFY" | "INTERACTION";
};

export function GenerationMonitorClient({
  batchId,
  initialBatch,
  initialItems,
}: {
  batchId: string;
  initialBatch: AdminWorkSimulationGenerationBatch;
  initialItems: AdminWorkSimulationGenerationItem[];
}) {
  const [batch, setBatch] = useState(initialBatch);
  const [items, setItems] = useState(initialItems);
  const [logs, setLogs] = useState<FeedEntry[]>([]);
  const [connected, setConnected] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancellingItemId, setCancellingItemId] = useState<string | null>(null);

  const snapshotQuery = useQuery({
    queryKey: adminQueryKeys.workSimulations.generationBatch(batchId),
    queryFn: async () => {
      const response = await fetch(
        `/api/admin/work-simulations/generations/${batchId}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        throw new Error("Failed to refresh generation snapshot.");
      }
      return (await response.json()) as {
        batch: AdminWorkSimulationGenerationBatch;
        items: AdminWorkSimulationGenerationItem[];
      };
    },
    initialData: {
      batch: initialBatch,
      items: initialItems,
    },
    refetchInterval: 15_000,
    staleTime: 5_000,
  });

  useEffect(() => {
    setBatch(snapshotQuery.data.batch);
    setItems(snapshotQuery.data.items);
  }, [snapshotQuery.data]);

  const appendLog = (entry: Omit<FeedEntry, "id">) => {
    setLogs((previous) =>
      [
        {
          ...entry,
          id: `${entry.timestamp}-${Math.random().toString(36).slice(2, 8)}`,
        },
        ...previous,
      ].slice(0, 50),
    );
  };

  useEffect(() => {
    const source = new EventSource(
      `/api/admin/work-simulations/generations/${batchId}/stream`,
    );

    source.onopen = () => {
      setConnected(true);
    };

    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(
          event.data,
        ) as AdminWorkSimulationStreamEvent;

        if (payload.type === "snapshot") {
          setBatch(payload.batch);
          setItems(payload.items);
          return;
        }

        if (payload.type === "item_update") {
          setItems((previous) => {
            const index = previous.findIndex(
              (item) => item.id === payload.item.id,
            );
            if (index === -1) {
              return [...previous, payload.item];
            }
            return previous.map((item) =>
              item.id === payload.item.id ? payload.item : item,
            );
          });
          return;
        }

        if (payload.type === "batch_status") {
          setBatch((previous) => ({
            ...previous,
            status: payload.status,
            totalItems: payload.totalItems,
            completedItems: payload.completedItems,
            failedItems: payload.failedItems,
            progressPercent: payload.progressPercent,
          }));
          if (payload.message) {
            appendLog({
              text: payload.message,
              timestamp: payload.timestamp,
            });
          }
          return;
        }

        if (payload.type === "task_progress") {
          appendLog({
            text: `${payload.cluster} / ${payload.role} · Task ${payload.taskSlot} ${payload.phase}`,
            timestamp: payload.timestamp,
          });
          return;
        }

        if (payload.type === "scene_generated") {
          appendLog({
            text: `${payload.cluster} / ${payload.role} · Scene ${payload.sceneType}${
              payload.sceneTitle ? ` (${payload.sceneTitle})` : ""
            }`,
            sceneType: payload.sceneType,
            timestamp: payload.timestamp,
          });
        }
      } catch {
        // ignore malformed stream messages
      }
    };

    source.onerror = () => {
      setConnected(false);
    };

    return () => {
      source.close();
    };
  }, [batchId]);

  const completedCount = useMemo(
    () => items.filter((item) => item.status === "completed").length,
    [items],
  );

  const canCancel = batch.status === "queued" || batch.status === "running";

  const cancelBatch = async () => {
    try {
      setIsCancelling(true);
      const response = await fetch(
        `/api/admin/work-simulations/generations/${batchId}/cancel`,
        { method: "POST" },
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "Failed to cancel batch.");
      }
      toast.success("Generation batch cancelled.");
      await snapshotQuery.refetch();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to cancel batch.",
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const cancelItem = async (itemId: string) => {
    try {
      setCancellingItemId(itemId);
      const response = await fetch(
        `/api/admin/work-simulations/generations/${batchId}/items/${itemId}/cancel`,
        { method: "POST" },
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          payload?.error ?? "Failed to cancel generation run.",
        );
      }
      toast.success("Generation run cancelled.");
      await snapshotQuery.refetch();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to cancel generation run.",
      );
    } finally {
      setCancellingItemId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Generation Monitor
          </h1>
          <p className="text-sm text-muted-foreground">
            Batch {batchId.slice(0, 12)} · {completedCount}/{items.length}{" "}
            completed
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
            {connected ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-600" />
            )}
            <span>
              {connected
                ? "Live stream connected"
                : "Reconnecting to generation stream..."}
            </span>
          </div>
        </div>
        {canCancel ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm">
                Cancel batch
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Cancel this generation batch?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This will stop active Mastra workflow runs and mark pending
                  items as cancelled.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isCancelling}>
                  Close
                </AlertDialogCancel>
                <AlertDialogAction
                  disabled={isCancelling}
                  onClick={() => {
                    void cancelBatch();
                  }}
                >
                  {isCancelling ? "Cancelling..." : "Confirm cancel"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Overall Progress</CardTitle>
          <CardDescription>
            Completed: {batch.completedItems} · Failed: {batch.failedItems} ·
            Total: {batch.totalItems}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Status</span>
            <Badge>{batch.status}</Badge>
          </div>
          <Progress value={batch.progressPercent} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Items</CardTitle>
          <CardDescription>
            {items.length} generation {items.length === 1 ? "item" : "items"} in
            this batch.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {items.length === 0 ? (
            <Empty>No items in this batch.</Empty>
          ) : (
            items.map((item) => {
              const statusIcon =
                item.status === "completed" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : item.status === "failed" || item.status === "degraded" ? (
                  <CircleAlert className="h-4 w-4 text-red-600" />
                ) : (
                  <CircleDashed className="h-4 w-4 animate-spin text-primary" />
                );

              const itemCancellable =
                item.status === "queued" || item.status === "running";

              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-border p-3 md:p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground break-words">
                        {item.cluster} · {item.role}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Tasks: {item.taskCount} · Progress:{" "}
                        {item.progressPercent}%
                      </p>
                      {item.message ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.message}
                        </p>
                      ) : null}
                      {item.error ? (
                        <p className="mt-1 text-xs text-red-600">
                          {item.error}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      {statusIcon}
                      <Badge variant="outline">{item.status}</Badge>
                    </div>
                  </div>

                  {(item.templateId || itemCancellable) ? (
                    <>
                      <Separator className="my-3" />
                      <div className="flex flex-wrap items-center gap-2">
                        {item.templateId ? (
                          <Button asChild size="sm" variant="outline">
                            <Link
                              href={`/admin/work-simulations/templates/${item.templateId}`}
                            >
                              Open template
                            </Link>
                          </Button>
                        ) : null}
                        {itemCancellable ? (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="destructive" size="sm">
                                Cancel run
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  Cancel this generation run?
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will stop the active Mastra run for this
                                  row and mark it cancelled.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel
                                  disabled={cancellingItemId === item.id}
                                >
                                  Close
                                </AlertDialogCancel>
                                <AlertDialogAction
                                  disabled={cancellingItemId === item.id}
                                  onClick={() => {
                                    void cancelItem(item.id);
                                  }}
                                >
                                  {cancellingItemId === item.id
                                    ? "Cancelling..."
                                    : "Confirm cancel"}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        ) : null}
                      </div>
                    </>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Task & Scene Feed</CardTitle>
          <CardDescription>
            Live events from the generation stream.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <Empty>Waiting for stream events...</Empty>
          ) : (
            <ScrollArea className="h-64">
              <div className="space-y-2 pr-3">
                {logs.map((entry) => {
                  const Icon = entry.sceneType
                    ? getSceneTypeIcon(entry.sceneType)
                    : Info;
                  return (
                    <div
                      key={entry.id}
                      className="flex items-start gap-2 text-xs text-muted-foreground"
                    >
                      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <p>
                        {new Date(entry.timestamp).toLocaleTimeString()} ·{" "}
                        {entry.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
