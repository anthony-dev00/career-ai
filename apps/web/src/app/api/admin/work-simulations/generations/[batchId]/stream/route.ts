import { NextResponse } from "next/server";
import { getSubscriptionToken, subscribe } from "@inngest/realtime";
import { z } from "zod";
import {
  AdminWorkSimulationGenerationBatchSchema,
  AdminWorkSimulationGenerationItemSchema,
  type AdminWorkSimulationGenerationItem,
  type AdminWorkSimulationStreamEvent,
} from "@thorneai/types";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { inngestClient } from "@/lib/inngest/client";
import { prisma } from "@/lib/prisma";
import {
  getAdminGenerationBatch,
  recalculateBatchProgress,
  updateTemplateVisibility,
} from "@/lib/admin/work-simulations";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const SUBSCRIPTION_MAX_RETRIES = 2;

const readyMadeProgressSchema = z.object({
  type: z.literal("admin_ready_made_progress"),
  cluster: z.string(),
  role: z.string(),
  phase: z.enum([
    "workflow_started",
    "planning_started",
    "task_started",
    "task_completed",
    "scene_generated",
    "workflow_completed",
    "workflow_failed",
  ]),
  taskSlot: z.number().int().min(1).optional(),
  totalTasks: z.number().int().min(1).optional(),
  sceneType: z.enum(["DESCRIPTION", "CHOICE", "CLASSIFY", "INTERACTION"]).optional(),
  sceneTitle: z.string().nullable().optional(),
  templateId: z.string().nullable().optional(),
  message: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
  timestamp: z.string().optional(),
});

type ReadyMadeProgressEvent = z.infer<typeof readyMadeProgressSchema>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractReadyMadeProgressEvent(value: unknown): ReadyMadeProgressEvent | null {
  const queue: unknown[] = [value];
  const visited = new Set<unknown>();

  while (queue.length > 0) {
    const candidate = queue.shift();
    if (!isRecord(candidate) || visited.has(candidate)) {
      continue;
    }

    visited.add(candidate);

    const parsed = readyMadeProgressSchema.safeParse(candidate);
    if (parsed.success) {
      return parsed.data;
    }

    for (const key of ["data", "payload", "output", "result", "event", "message"]) {
      if (Object.prototype.hasOwnProperty.call(candidate, key)) {
        queue.push(candidate[key]);
      }
    }
  }

  return null;
}

function itemProgressFromEvent(
  item: AdminWorkSimulationGenerationItem,
  event: ReadyMadeProgressEvent,
) {
  const safeTotal = Math.max(item.taskCount, event.totalTasks ?? item.taskCount, 1);

  if (event.phase === "workflow_started") return 10;
  if (event.phase === "planning_started") return 20;
  if (event.phase === "task_started") {
    const slot = Math.min(Math.max(event.taskSlot ?? 1, 1), safeTotal);
    return Math.min(85, 20 + Math.floor((slot / safeTotal) * 40));
  }
  if (event.phase === "task_completed") {
    const slot = Math.min(Math.max(event.taskSlot ?? safeTotal, 1), safeTotal);
    return Math.min(95, 30 + Math.floor((slot / safeTotal) * 60));
  }
  if (event.phase === "scene_generated") {
    return Math.min(95, Math.max(item.progressPercent, 35));
  }
  if (event.phase === "workflow_completed" || event.phase === "workflow_failed") {
    return 100;
  }

  return item.progressPercent;
}

async function readNormalizedItem(itemId: string) {
  const item = await prisma.adminSimulationGenerationItem.findUnique({
    where: { id: itemId },
  });
  if (!item) return null;

  return AdminWorkSimulationGenerationItemSchema.parse({
    id: item.id,
    batchId: item.batchId,
    cluster: item.cluster,
    role: item.role,
    taskCount: item.taskCount,
    status: item.status,
    progressPercent: item.progressPercent,
    templateId: item.templateId,
    workflowId: item.workflowId,
    runId: item.runId,
    message: item.message,
    error: item.error,
    startedAt: item.startedAt?.toISOString() ?? null,
    completedAt: item.completedAt?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  });
}

async function applyVisibilityFromBatch(batchId: string, templateId: string) {
  const batch = await prisma.adminSimulationGenerationBatch.findUnique({
    where: { id: batchId },
    select: {
      visibilityMode: true,
      organizationIds: true,
    },
  });
  if (!batch) return;

  const organizationIds = Array.isArray(batch.organizationIds)
    ? batch.organizationIds.filter((value): value is string => typeof value === "string")
    : [];

  await updateTemplateVisibility({
    templateId,
    visibilityMode: batch.visibilityMode,
    organizationIds,
  });
}

async function updateItemFromProgressEvent(
  item: AdminWorkSimulationGenerationItem,
  event: ReadyMadeProgressEvent,
) {
  const progressPercent = itemProgressFromEvent(item, event);

  const status =
    event.phase === "workflow_completed"
      ? "completed"
      : event.phase === "workflow_failed"
        ? "failed"
        : item.status === "queued"
          ? "running"
          : item.status;

  const updated = await prisma.adminSimulationGenerationItem.update({
    where: { id: item.id },
    data: {
      status,
      progressPercent,
      message: event.message ?? item.message,
      error: event.error ?? (status === "failed" ? "Workflow failed." : item.error),
      templateId: event.templateId ?? item.templateId,
      completedAt:
        event.phase === "workflow_completed" || event.phase === "workflow_failed"
          ? new Date()
          : item.completedAt
            ? new Date(item.completedAt)
            : null,
    },
  });

  if (event.phase === "workflow_completed" && updated.templateId) {
    await applyVisibilityFromBatch(item.batchId, updated.templateId);
  }

  await recalculateBatchProgress(item.batchId);

  return readNormalizedItem(item.id);
}

function toSseChunk(payload: AdminWorkSimulationStreamEvent) {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ batchId: string }> },
) {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_VIEW);
    const { batchId } = await context.params;

    const initial = await getAdminGenerationBatch(batchId);
    if (!initial) {
      return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    }

    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const subscriptions: Array<{ cancel: () => Promise<void> }> = [];
        const retryTimers = new Set<ReturnType<typeof setTimeout>>();
        let keepalive: ReturnType<typeof setInterval> | null = null;
        let closed = false;
        const subscribedItemIds = new Set<string>();

        const cleanup = async () => {
          if (closed) return;
          closed = true;

          if (keepalive) {
            clearInterval(keepalive);
            keepalive = null;
          }

          for (const timer of retryTimers) {
            clearTimeout(timer);
          }
          retryTimers.clear();

          await Promise.all(
            subscriptions.map((subscription) => subscription.cancel().catch(() => undefined)),
          );
          subscriptions.length = 0;
        };

        const send = (payload: AdminWorkSimulationStreamEvent) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(toSseChunk(payload)));
          } catch {
            void cleanup();
          }
        };

        const sendBatchStatus = async (message: string | null) => {
          const latestBatch = await getAdminGenerationBatch(batchId);
          if (!latestBatch) return;

          send({
            type: "batch_status",
            batchId: latestBatch.batch.id,
            status: latestBatch.batch.status,
            totalItems: latestBatch.batch.totalItems,
            completedItems: latestBatch.batch.completedItems,
            failedItems: latestBatch.batch.failedItems,
            progressPercent: latestBatch.batch.progressPercent,
            message,
            timestamp: new Date().toISOString(),
          });
        };

        const markItemDegraded = async (itemId: string, errorMessage: string) => {
          await prisma.adminSimulationGenerationItem.update({
            where: { id: itemId },
            data: {
              status: "degraded",
              progressPercent: 100,
              error: errorMessage,
              message: "Realtime subscription degraded.",
              completedAt: new Date(),
            },
          });

          await recalculateBatchProgress(batchId);
          const normalized = await readNormalizedItem(itemId);
          if (normalized) {
            send({
              type: "item_update",
              item: normalized,
              timestamp: new Date().toISOString(),
            });
          }
          await sendBatchStatus(errorMessage);
        };

        const subscribeToItem = async (
          item: AdminWorkSimulationGenerationItem,
          attempt = 0,
        ) => {
          if (closed || subscribedItemIds.has(item.id) || !item.workflowId || !item.runId) {
            return;
          }

          try {
            const token = await getSubscriptionToken(inngestClient, {
              channel: `workflow:${item.workflowId}:${item.runId}`,
              topics: ["watch"],
            });

            const subscription = await subscribe(token, async (message) => {
              const progressEvent = extractReadyMadeProgressEvent(message);
              if (!progressEvent) return;

              const latestItem = await readNormalizedItem(item.id);
              if (!latestItem) return;

              const normalized = await updateItemFromProgressEvent(latestItem, progressEvent);
              if (!normalized) return;

              send({
                type: "item_update",
                item: normalized,
                timestamp: new Date().toISOString(),
              });

              if (progressEvent.phase === "task_started" || progressEvent.phase === "task_completed") {
                send({
                  type: "task_progress",
                  itemId: normalized.id,
                  cluster: normalized.cluster,
                  role: normalized.role,
                  taskSlot: progressEvent.taskSlot ?? 1,
                  phase: progressEvent.phase === "task_started" ? "started" : "completed",
                  message: progressEvent.message ?? null,
                  timestamp: new Date().toISOString(),
                });
              }

              if (progressEvent.phase === "scene_generated" && progressEvent.sceneType) {
                send({
                  type: "scene_generated",
                  itemId: normalized.id,
                  cluster: normalized.cluster,
                  role: normalized.role,
                  taskSlot: progressEvent.taskSlot ?? 1,
                  sceneType: progressEvent.sceneType,
                  sceneTitle: progressEvent.sceneTitle ?? null,
                  timestamp: new Date().toISOString(),
                });
              }

              await sendBatchStatus(progressEvent.message ?? null);
            });

            subscriptions.push(subscription);
            subscribedItemIds.add(item.id);
          } catch (error) {
            if (closed) return;

            if (attempt < SUBSCRIPTION_MAX_RETRIES) {
              const retryDelayMs = 1000 * (attempt + 1);
              const timer = setTimeout(() => {
                retryTimers.delete(timer);
                void subscribeToItem(item, attempt + 1);
              }, retryDelayMs);
              retryTimers.add(timer);
              return;
            }

            const errorMessage =
              error instanceof Error && error.message.trim().length > 0
                ? error.message
                : "Failed to subscribe to workflow updates.";
            await markItemDegraded(item.id, errorMessage);
          }
        };

        const initialEvent = {
          type: "snapshot" as const,
          batch: AdminWorkSimulationGenerationBatchSchema.parse(initial.batch),
          items: initial.items,
          timestamp: new Date().toISOString(),
        };
        send(initialEvent);

        keepalive = setInterval(() => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(": keepalive\n\n"));
          } catch {
            void cleanup();
          }
        }, 15000);

        request.signal.addEventListener(
          "abort",
          () => {
            void cleanup();
          },
          { once: true },
        );

        const activeItems = initial.items.filter(
          (item) =>
            item.workflowId &&
            item.runId &&
            item.status !== "completed" &&
            item.status !== "failed" &&
            item.status !== "degraded",
        );

        await Promise.all(
          activeItems.map(async (item) => subscribeToItem(item)),
        );
      },
      async cancel() {
        // stream cleanup is handled by abort listener in start
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to start generation stream.",
      logTag: "[admin/work-simulations/generations/:id/stream][GET]",
    });
  }
}
