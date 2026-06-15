"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import type { AdminGenerationBatchListItem } from "@/lib/admin/work-simulations";
import {
  AdminPage,
  AdminPageHeader,
} from "@/components/admin/layout/AdminPage";

export function GenerationBatchesPageClient({
  initialItems,
}: {
  initialItems: AdminGenerationBatchListItem[];
}) {
  const [items, setItems] = useState(initialItems);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [cancellingBatchId, setCancellingBatchId] = useState<string | null>(
    null,
  );
  const [isCancellingGroup, setIsCancellingGroup] = useState(false);

  const activeCount = useMemo(
    () =>
      items.filter(
        (item) => item.status === "queued" || item.status === "running",
      ).length,
    [items],
  );

  const refresh = async () => {
    try {
      setIsRefreshing(true);
      const response = await fetch("/api/admin/work-simulations/generations", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Failed to refresh generations.");
      const payload = (await response.json()) as {
        items: AdminGenerationBatchListItem[];
      };
      setItems(payload.items);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to refresh generations.",
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  const cancelBatch = async (batchId: string) => {
    try {
      setCancellingBatchId(batchId);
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
      await refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to cancel batch.",
      );
    } finally {
      setCancellingBatchId(null);
    }
  };

  const cancelActiveBatches = async () => {
    const activeBatchIds = items
      .filter(
        (item) => item.status === "queued" || item.status === "running",
      )
      .map((item) => item.id);
    if (activeBatchIds.length === 0) return;

    try {
      setIsCancellingGroup(true);
      const results = await Promise.all(
        activeBatchIds.map(async (batchId) => {
          const response = await fetch(
            `/api/admin/work-simulations/generations/${batchId}/cancel`,
            { method: "POST" },
          );
          return response.ok;
        }),
      );
      const successCount = results.filter(Boolean).length;
      if (successCount === 0) {
        throw new Error("Failed to cancel active batches.");
      }
      if (successCount < activeBatchIds.length) {
        toast.warning(
          `Cancelled ${successCount} of ${activeBatchIds.length} active batches.`,
        );
      } else {
        toast.success(`Cancelled ${successCount} active batches.`);
      }
      await refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to cancel active batches.",
      );
    } finally {
      setIsCancellingGroup(false);
    }
  };

  return (
    <AdminPage>
      <AdminPageHeader
        title="Generation Batches"
        description={`${items.length} total · ${activeCount} active`}
        actions={
          <>
            {activeCount > 0 ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" disabled={isCancellingGroup}>
                    {isCancellingGroup ? "Cancelling..." : "Cancel all active"}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Cancel all active batches?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      This will stop queued/running batches and mark their pending
                      items cancelled.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={isCancellingGroup}>
                      Close
                    </AlertDialogCancel>
                    <AlertDialogAction
                      disabled={isCancellingGroup}
                      onClick={() => {
                        void cancelActiveBatches();
                      }}
                    >
                      {isCancellingGroup
                        ? "Cancelling..."
                        : "Confirm cancel all"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}
            <Button
              variant="outline"
              onClick={() => {
                void refresh();
              }}
              disabled={isRefreshing}
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">All Batches</CardTitle>
          <CardDescription>
            View and manage work simulation generation batches.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <Empty>No generation batches yet.</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((batch) => {
                  const cancellable =
                    batch.status === "queued" || batch.status === "running";
                  return (
                    <TableRow key={batch.id}>
                      <TableCell className="font-mono text-xs">
                        {batch.id.slice(0, 12)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {batch.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {batch.completedItems}/{batch.totalItems} completed ·{" "}
                        {batch.failedItems} failed ·{" "}
                        {Math.round(batch.progressPercent)}%
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(batch.updatedAt).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link
                              href={`/admin/work-simulations/generations/${batch.id}`}
                            >
                              Open
                            </Link>
                          </Button>
                          {cancellable ? (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="destructive" size="sm">
                                  Cancel
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    Cancel this generation batch?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This will stop active Mastra runs and mark
                                    pending items as cancelled.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel
                                    disabled={cancellingBatchId === batch.id}
                                  >
                                    Close
                                  </AlertDialogCancel>
                                  <AlertDialogAction
                                    disabled={cancellingBatchId === batch.id}
                                    onClick={() => {
                                      void cancelBatch(batch.id);
                                    }}
                                  >
                                    {cancellingBatchId === batch.id
                                      ? "Cancelling..."
                                      : "Confirm cancel"}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </AdminPage>
  );
}
