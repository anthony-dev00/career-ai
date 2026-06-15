import type {
  AdminWorkSimulationGenerateRow,
  AdminWorkSimulationVisibilityMode,
  SimulationGenerationState,
} from "@thorneai/types";
import {
  AdminWorkSimulationGenerateRowSchema,
  AdminWorkSimulationGenerationBatchSchema,
  AdminWorkSimulationGenerationItemSchema,
  AdminWorkSimulationVisibilityModeSchema,
} from "@thorneai/types";
import { ReadyMadeWorkSimulationBlueprintSchema } from "@thorneai/types/simulations";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import {
  cancelSimulationWorkflowRun,
  triggerSimulationGenerationWorkflow,
} from "@/lib/simulation/ai";
import { recordSimulationWorkflowRunAccess } from "@/lib/simulation/workflow-access";
import { CAREER_CLUSTERS, CAREER_CLUSTER_ROLES } from "@/types/simulations/data";

const clusterSet = new Set<string>(CAREER_CLUSTERS);

const roleByCluster = new Map<string, Set<string>>(
  Object.entries(CAREER_CLUSTER_ROLES).map(([cluster, roles]) => [
    cluster,
    new Set(roles),
  ]),
);

function isValidClusterRole(cluster: string, role: string) {
  const roles = roleByCluster.get(cluster);
  return Boolean(roles?.has(role));
}

async function runWithConcurrencyLimit<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
) {
  if (!items.length) {
    return;
  }

  const concurrency = Math.max(1, Math.min(limit, items.length));
  let cursor = 0;

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        await worker(items[index]);
      }
    }),
  );
}

export type AdminWorkSimulationCatalogQuery = {
  search?: string;
  clusters?: string[];
  roles?: string[];
  organizationIds?: string[];
  visibilityMode?: "ALL" | AdminWorkSimulationVisibilityMode;
  page?: number;
  pageSize?: number;
};

export type AdminWorkSimulationCatalogItem = {
  id: string;
  cluster: string;
  role: string;
  variantIndex: number;
  version: number;
  name: string | null;
  description: string | null;
  goal: string | null;
  sourceModel: string | null;
  generatedAt: string | null;
  updatedAt: string;
  visibilityMode: AdminWorkSimulationVisibilityMode;
  organizationIds: string[];
  organizationNames: string[];
};

export async function getAdminWorkSimulationCatalog(
  query: AdminWorkSimulationCatalogQuery,
): Promise<{
  items: AdminWorkSimulationCatalogItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
  const search = query.search?.trim() ?? "";

  const andFilters: Array<Record<string, unknown>> = [];

  if (query.organizationIds?.length) {
    andFilters.push({
      OR: [
        { visibilityMode: "ALL_ORGS" as const },
        {
          organizationAccesses: {
            some: {
              organizationId: { in: query.organizationIds },
            },
          },
        },
      ],
    });
  }

  if (search.length) {
    andFilters.push({
      OR: [
        { cluster: { contains: search, mode: "insensitive" as const } },
        { role: { contains: search, mode: "insensitive" as const } },
        { name: { contains: search, mode: "insensitive" as const } },
        {
          description: { contains: search, mode: "insensitive" as const },
        },
      ],
    });
  }

  const where = {
    status: "ACTIVE" as const,
    ...(query.clusters?.length ? { cluster: { in: query.clusters } } : {}),
    ...(query.roles?.length ? { role: { in: query.roles } } : {}),
    ...(
      query.visibilityMode && query.visibilityMode !== "ALL"
        ? { visibilityMode: query.visibilityMode }
        : {}
    ),
    ...(andFilters.length ? { AND: andFilters } : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.readyMadeWorkSimulation.count({ where }),
    prisma.readyMadeWorkSimulation.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        cluster: true,
        role: true,
        variantIndex: true,
        version: true,
        name: true,
        description: true,
        goal: true,
        sourceModel: true,
        generatedAt: true,
        updatedAt: true,
        visibilityMode: true,
        organizationAccesses: {
          select: {
            organizationId: true,
            organization: { select: { name: true } },
          },
          orderBy: { organization: { name: "asc" } },
        },
      },
    }),
  ]);

  const items: AdminWorkSimulationCatalogItem[] = rows.map((row) => ({
    id: row.id,
    cluster: row.cluster,
    role: row.role,
    variantIndex: row.variantIndex,
    version: row.version,
    name: row.name,
    description: row.description,
    goal: row.goal,
    sourceModel: row.sourceModel,
    generatedAt: row.generatedAt ? row.generatedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
    visibilityMode: row.visibilityMode as AdminWorkSimulationVisibilityMode,
    organizationIds: row.organizationAccesses.map((entry) => entry.organizationId),
    organizationNames: row.organizationAccesses.map(
      (entry) => entry.organization.name,
    ),
  }));

  return { items, total, page, pageSize };
}

export async function getAdminWorkSimulationOptions(input?: {
  clusters?: string[];
}) {
  const clusters = input?.clusters?.length
    ? input.clusters.filter((value) => clusterSet.has(value))
    : CAREER_CLUSTERS;

  const roles = Array.from(
    new Set(
      clusters.flatMap((cluster) =>
        (CAREER_CLUSTER_ROLES[cluster] ?? []).map((role) => role),
      ),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const organizations = await prisma.organization.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true },
  });

  return {
    clusters: CAREER_CLUSTERS,
    roles,
    organizations,
  };
}

export async function updateTemplateVisibility(input: {
  templateId: string;
  visibilityMode: AdminWorkSimulationVisibilityMode;
  organizationIds?: string[];
}) {
  const visibilityMode = AdminWorkSimulationVisibilityModeSchema.parse(
    input.visibilityMode,
  );
  const organizationIds = Array.from(
    new Set((input.organizationIds ?? []).filter(Boolean)),
  );

  if (visibilityMode === "SELECTED_ORGS" && organizationIds.length === 0) {
    throw new Error("SELECTED_ORGS requires at least one organization.");
  }

  return prisma.$transaction(async (tx) => {
    const template = await tx.readyMadeWorkSimulation.update({
      where: { id: input.templateId },
      data: { visibilityMode },
      select: { id: true },
    });

    await tx.readyMadeWorkSimulationOrgAccess.deleteMany({
      where: { readyMadeId: template.id },
    });

    if (visibilityMode === "SELECTED_ORGS" && organizationIds.length > 0) {
      await tx.readyMadeWorkSimulationOrgAccess.createMany({
        data: organizationIds.map((organizationId) => ({
          readyMadeId: template.id,
          organizationId,
        })),
        skipDuplicates: true,
      });
    }

    return tx.readyMadeWorkSimulation.findUniqueOrThrow({
      where: { id: template.id },
      select: {
        id: true,
        visibilityMode: true,
        organizationAccesses: {
          select: {
            organizationId: true,
            organization: { select: { name: true } },
          },
        },
      },
    });
  });
}

export async function getTemplateDetail(templateId: string) {
  return prisma.readyMadeWorkSimulation.findUnique({
    where: { id: templateId },
    include: {
      currentVersion: true,
      organizationAccesses: {
        include: { organization: { select: { id: true, name: true } } },
        orderBy: { organization: { name: "asc" } },
      },
    },
  });
}

function toDeterministicId(parts: Array<string | number>) {
  return parts.join("-");
}

export function buildPreviewStateFromBlueprint(input: {
  templateId: string;
  cluster: string;
  role: string;
  name: string | null;
  description: string | null;
  goal: string | null;
  blueprint: unknown;
}): SimulationGenerationState {
  const blueprint = ReadyMadeWorkSimulationBlueprintSchema.parse(input.blueprint);
  const now = new Date().toISOString();
  const sessionId = toDeterministicId(["template", input.templateId, "session"]);

  return {
    session: {
      id: sessionId,
      cluster: input.cluster,
      role: input.role,
      name: input.name ?? blueprint.session.name,
      description: input.description ?? blueprint.session.description,
      goal: input.goal ?? blueprint.session.goal,
      overallScore: null,
      createdAt: now,
      updatedAt: now,
    },
    tasks: blueprint.tasks.map((task, taskIndex) => {
      const taskId = toDeterministicId([
        "template",
        input.templateId,
        "task",
        taskIndex + 1,
      ]);

      return {
        id: taskId,
        sessionId,
        name: task.name,
        description: task.description,
        goal: task.goal,
        createdAt: now,
        updatedAt: now,
        scenes: task.scenes.map((scene, sceneIndex) => {
          const sceneId = toDeterministicId([
            "template",
            input.templateId,
            "task",
            taskIndex + 1,
            "scene",
            sceneIndex + 1,
          ]);

          return {
            id: sceneId,
            taskId,
            type: scene.type,
            title: scene.title,
            description: scene.description,
            createdAt: now,
            updatedAt: now,
            choice:
              scene.type === "CHOICE"
                ? {
                    id: `${sceneId}-choice`,
                    sceneId,
                    createdAt: now,
                    updatedAt: now,
                    helpTip: scene.content.helpTip ?? null,
                    content: scene.content,
                    state: null,
                  }
                : null,
            classify:
              scene.type === "CLASSIFY"
                ? {
                    id: `${sceneId}-classify`,
                    sceneId,
                    createdAt: now,
                    updatedAt: now,
                    helpTip: scene.content.helpTip ?? null,
                    content: scene.content,
                    state: null,
                  }
                : null,
            interaction:
              scene.type === "INTERACTION"
                ? {
                    id: `${sceneId}-interaction`,
                    sceneId,
                    createdAt: now,
                    updatedAt: now,
                    content: scene.content,
                  }
                : null,
            descriptionDocument:
              scene.type === "DESCRIPTION"
                ? {
                    id: `${sceneId}-description`,
                    sceneId,
                    createdAt: now,
                    updatedAt: now,
                    markdown: scene.markdown,
                  }
                : null,
            progress: null,
          };
        }),
      };
    }),
    status: {
      phase: "completed",
      message: "Template preview",
    },
  };
}

export type AdminCreateGenerationBatchInput = {
  adminId: string;
  organizationIds?: string[];
  applyVisibility: {
    visibilityMode: AdminWorkSimulationVisibilityMode;
    organizationIds?: string[];
  };
  rows: AdminWorkSimulationGenerateRow[];
};

function dedupeRows(rows: AdminWorkSimulationGenerateRow[]) {
  const map = new Map<string, AdminWorkSimulationGenerateRow>();
  for (const row of rows) {
    const key = `${row.cluster}:::${row.role}`;
    map.set(key, row);
  }
  return Array.from(map.values());
}

async function dispatchAdminGenerationBatch(input: {
  batchId: string;
  rows: AdminWorkSimulationGenerateRow[];
  visibilityMode: AdminWorkSimulationVisibilityMode;
  visibilityOrganizationIds: string[];
}) {
  try {
    await prisma.adminSimulationGenerationBatch.update({
      where: { id: input.batchId },
      data: {
        status: "running",
        startedAt: new Date(),
        completedAt: null,
      },
    });

    const items = await prisma.adminSimulationGenerationItem.findMany({
      where: { batchId: input.batchId },
      orderBy: { createdAt: "asc" },
      select: { id: true, cluster: true, role: true, taskCount: true },
    });

    await runWithConcurrencyLimit(items, 4, async (item) => {
      try {
        const result = await triggerSimulationGenerationWorkflow({
          target: "READY_MADE_TEMPLATE",
          cluster: item.cluster,
          role: item.role,
          taskCount: item.taskCount,
          overwrite: true,
          notifyCompletionEmail: false,
          isGenerated: false,
          skipBilling: true,
          ownershipScope: "GLOBAL",
          visibilityScope: "GLOBAL",
        });

        if (!result.triggered || !result.run) {
          await prisma.adminSimulationGenerationItem.update({
            where: { id: item.id },
            data: {
              status: "failed",
              progressPercent: 100,
              completedAt: new Date(),
              error: "Failed to trigger workflow run.",
            },
          });
          return;
        }

        await prisma.adminSimulationGenerationItem.update({
          where: { id: item.id },
          data: {
            status: "running",
            progressPercent: 5,
            message: "Workflow queued.",
            workflowId: result.run.workflowId,
            runId: result.run.runId,
            startedAt: new Date(),
          },
        });

        await recordSimulationWorkflowRunAccess({
          workflowId: result.run.workflowId,
          runId: result.run.runId,
          workflowName: result.run.workflowId,
          resourceType: "GENERATION_JOB",
          resourceId: item.id,
          ownershipScope: "GLOBAL",
          visibilityScope: "GLOBAL",
          userId: null,
          organizationId: null,
        });
      } catch (error) {
        await prisma.adminSimulationGenerationItem.update({
          where: { id: item.id },
          data: {
            status: "failed",
            progressPercent: 100,
            completedAt: new Date(),
            error: error instanceof Error ? error.message : String(error),
          },
        });
      }
    });

    await recalculateBatchProgress(input.batchId);
    await applyVisibilityToExistingTemplates({
      rows: input.rows,
      visibilityMode: input.visibilityMode,
      organizationIds: input.visibilityOrganizationIds,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error({
      batchId: input.batchId,
      error: message,
    }, "[admin/work-simulations] Batch dispatch failed");

    const now = new Date();
    await prisma.adminSimulationGenerationItem.updateMany({
      where: {
        batchId: input.batchId,
        status: { in: ["queued", "running"] },
      },
      data: {
        status: "failed",
        progressPercent: 100,
        completedAt: now,
        error: message,
      },
    });

    await recalculateBatchProgress(input.batchId);
  }
}

export async function createAdminGenerationBatch(
  input: AdminCreateGenerationBatchInput,
) {
  const normalizedRows = dedupeRows(
    input.rows.map((row) => AdminWorkSimulationGenerateRowSchema.parse(row)),
  );
  if (normalizedRows.length === 0) {
    throw new Error("At least one row is required.");
  }

  for (const row of normalizedRows) {
    if (!clusterSet.has(row.cluster) || !isValidClusterRole(row.cluster, row.role)) {
      throw new Error(`Invalid cluster/role pair: ${row.cluster} / ${row.role}`);
    }
  }

  const visibilityMode = AdminWorkSimulationVisibilityModeSchema.parse(
    input.applyVisibility.visibilityMode,
  );
  const visibilityOrganizationIds = Array.from(
    new Set((input.applyVisibility.organizationIds ?? []).filter(Boolean)),
  );

  if (visibilityMode === "SELECTED_ORGS" && visibilityOrganizationIds.length === 0) {
    throw new Error("SELECTED_ORGS requires organizationIds.");
  }

  const selectedOrganizationIds = Array.from(
    new Set((input.organizationIds ?? []).filter(Boolean)),
  );
  const batchOrganizationIds =
    visibilityMode === "SELECTED_ORGS"
      ? visibilityOrganizationIds
      : selectedOrganizationIds;

  const batch = await prisma.$transaction(async (tx) => {
    const created = await tx.adminSimulationGenerationBatch.create({
      data: {
        adminId: input.adminId,
        status: "queued",
        visibilityMode,
        organizationIds: batchOrganizationIds,
        rows: normalizedRows,
        totalItems: normalizedRows.length,
        progressPercent: 0,
        startedAt: null,
      },
      select: { id: true },
    });

    await tx.adminSimulationGenerationItem.createMany({
      data: normalizedRows.map((row) => ({
        batchId: created.id,
        cluster: row.cluster,
        role: row.role,
        taskCount: row.taskCount,
        status: "queued",
        progressPercent: 0,
      })),
    });

    return created;
  });

  void dispatchAdminGenerationBatch({
    batchId: batch.id,
    rows: normalizedRows,
    visibilityMode,
    visibilityOrganizationIds,
  }).catch((error) => {
    logger.error({ error: String(error) }, "[admin/work-simulations] Failed to start batch dispatcher");
  });

  return batch.id;
}

export async function getAdminGenerationBatch(batchId: string) {
  const batch = await prisma.adminSimulationGenerationBatch.findUnique({
    where: { id: batchId },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!batch) {
    return null;
  }

  const normalizedBatch = AdminWorkSimulationGenerationBatchSchema.parse({
    id: batch.id,
    adminId: batch.adminId,
    status: batch.status,
    visibilityMode: batch.visibilityMode,
    organizationIds: Array.isArray(batch.organizationIds)
      ? batch.organizationIds
      : [],
    totalItems: batch.totalItems,
    completedItems: batch.completedItems,
    failedItems: batch.failedItems,
    progressPercent: batch.progressPercent,
    createdAt: batch.createdAt.toISOString(),
    updatedAt: batch.updatedAt.toISOString(),
    startedAt: batch.startedAt?.toISOString() ?? null,
    completedAt: batch.completedAt?.toISOString() ?? null,
  });

  const normalizedItems = batch.items.map((item) =>
    AdminWorkSimulationGenerationItemSchema.parse({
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
    }),
  );

  return {
    batch: normalizedBatch,
    items: normalizedItems,
  };
}

export type AdminGenerationBatchListItem = {
  id: string;
  status: "queued" | "running" | "completed" | "failed" | "partial";
  visibilityMode: AdminWorkSimulationVisibilityMode;
  totalItems: number;
  completedItems: number;
  failedItems: number;
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
};

export async function getAdminGenerationBatches() {
  const rows = await prisma.adminSimulationGenerationBatch.findMany({
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      status: true,
      visibilityMode: true,
      totalItems: true,
      completedItems: true,
      failedItems: true,
      progressPercent: true,
      createdAt: true,
      updatedAt: true,
      startedAt: true,
      completedAt: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    status: row.status as "queued" | "running" | "completed" | "failed" | "partial",
    visibilityMode: row.visibilityMode as AdminWorkSimulationVisibilityMode,
    totalItems: row.totalItems,
    completedItems: row.completedItems,
    failedItems: row.failedItems,
    progressPercent: row.progressPercent,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
  }));
}

export async function cancelAdminGenerationBatch(batchId: string) {
  const batch = await prisma.adminSimulationGenerationBatch.findUnique({
    where: { id: batchId },
    include: { items: true },
  });
  if (!batch) {
    throw new Error("Batch not found.");
  }

  if (batch.status === "completed" || batch.status === "failed" || batch.status === "partial") {
    return getAdminGenerationBatch(batchId);
  }

  const now = new Date();
  const candidates = batch.items.filter(
    (item) => item.status === "queued" || item.status === "running",
  );

  await runWithConcurrencyLimit(candidates, 4, async (item) => {
      let errorMessage: string | null = null;
      if (item.workflowId && item.runId) {
        const result = await cancelSimulationWorkflowRun({
          workflowId: item.workflowId,
          runId: item.runId,
        });
        if (!result.cancelled) {
          errorMessage = result.error ?? "Unable to cancel run in Mastra.";
        }
      }

      await prisma.adminSimulationGenerationItem.update({
        where: { id: item.id },
        data: {
          status: "failed",
          progressPercent: 100,
          completedAt: now,
          message: "Cancelled by admin.",
          error: errorMessage,
        },
      });
    });

  await recalculateBatchProgress(batchId);
  return getAdminGenerationBatch(batchId);
}

export async function cancelAdminGenerationItem(input: {
  batchId: string;
  itemId: string;
}) {
  const item = await prisma.adminSimulationGenerationItem.findUnique({
    where: { id: input.itemId },
    include: { batch: true },
  });

  if (!item || item.batchId !== input.batchId) {
    throw new Error("Generation item not found.");
  }

  if (
    item.status === "completed" ||
    item.status === "failed" ||
    item.status === "degraded"
  ) {
    return getAdminGenerationBatch(input.batchId);
  }

  const now = new Date();
  let errorMessage: string | null = null;

  if (item.workflowId && item.runId) {
    const result = await cancelSimulationWorkflowRun({
      workflowId: item.workflowId,
      runId: item.runId,
    });
    if (!result.cancelled) {
      errorMessage = result.error ?? "Unable to cancel run in Mastra.";
    }
  }

  await prisma.adminSimulationGenerationItem.update({
    where: { id: item.id },
    data: {
      status: "failed",
      progressPercent: 100,
      completedAt: now,
      message: "Cancelled by admin.",
      error: errorMessage,
    },
  });

  await recalculateBatchProgress(input.batchId);
  return getAdminGenerationBatch(input.batchId);
}

export async function deleteAdminReadyMadeTemplate(templateId: string) {
  const existing = await prisma.readyMadeWorkSimulation.findUnique({
    where: { id: templateId },
    select: { id: true },
  });
  if (!existing) {
    throw new Error("Template not found.");
  }

  await prisma.readyMadeWorkSimulation.update({
    where: { id: templateId },
    data: { status: "ARCHIVED" },
  });

  return { id: templateId };
}

export type AdminActiveGenerationBatchListItem = {
  id: string;
  status: "queued" | "running" | "completed" | "failed" | "partial";
  progressPercent: number;
  totalItems: number;
  completedItems: number;
  failedItems: number;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
};

export async function getAdminActiveGenerationBatches(input?: { limit?: number }) {
  const limit = Math.min(100, Math.max(1, input?.limit ?? 25));
  const rows = await prisma.adminSimulationGenerationBatch.findMany({
    where: {
      status: { in: ["queued", "running"] },
    },
    orderBy: [{ updatedAt: "desc" }],
    take: limit,
    select: {
      id: true,
      status: true,
      progressPercent: true,
      totalItems: true,
      completedItems: true,
      failedItems: true,
      createdAt: true,
      updatedAt: true,
      startedAt: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    status: row.status as "queued" | "running" | "completed" | "failed" | "partial",
    progressPercent: row.progressPercent,
    totalItems: row.totalItems,
    completedItems: row.completedItems,
    failedItems: row.failedItems,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
  }));
}

export async function recalculateBatchProgress(batchId: string) {
  const batch = await prisma.adminSimulationGenerationBatch.findUnique({
    where: { id: batchId },
    include: {
      items: {
        select: {
          status: true,
          progressPercent: true,
        },
      },
    },
  });
  if (!batch) return null;

  const total = batch.items.length;
  const completed = batch.items.filter((item) => item.status === "completed").length;
  const failed = batch.items.filter((item) =>
    item.status === "failed" || item.status === "degraded",
  ).length;

  const aggregateProgress =
    total > 0
      ? batch.items.reduce((sum, item) => sum + item.progressPercent, 0) / total
      : 0;

  const done = completed + failed >= total && total > 0;
  const status =
    done && failed === 0
      ? "completed"
      : done && completed > 0
        ? "partial"
        : done
          ? "failed"
          : "running";

  return prisma.adminSimulationGenerationBatch.update({
    where: { id: batch.id },
    data: {
      totalItems: total,
      completedItems: completed,
      failedItems: failed,
      progressPercent: Number(aggregateProgress.toFixed(2)),
      status,
      completedAt: done ? new Date() : null,
    },
  });
}

export async function applyVisibilityToExistingTemplates(input: {
  rows: AdminWorkSimulationGenerateRow[];
  visibilityMode: AdminWorkSimulationVisibilityMode;
  organizationIds: string[];
}) {
  await runWithConcurrencyLimit(input.rows, 4, async (row) => {
      const existing = await prisma.readyMadeWorkSimulation.findFirst({
        where: {
          status: "ACTIVE",
          cluster: row.cluster,
          role: row.role,
        },
        orderBy: [{ variantIndex: "desc" }, { updatedAt: "desc" }],
        select: { id: true },
      });
      if (!existing) return;
      await updateTemplateVisibility({
        templateId: existing.id,
        visibilityMode: input.visibilityMode,
        organizationIds: input.organizationIds,
      });
    });
}
