import { prisma } from "@/lib/prisma";

export type SimulationOwnershipScope = "GLOBAL" | "TENANT";
export type SimulationVisibilityScope = "GLOBAL" | "TENANT" | "INDIVIDUAL";
export type SimulationWorkflowResourceType =
  | "SESSION"
  | "READY_MADE_TEMPLATE"
  | "GENERATION_JOB";

export type SimulationWorkflowRunAccessInput = {
  workflowId: string;
  runId: string;
  workflowName: string;
  resourceType: SimulationWorkflowResourceType;
  resourceId: string;
  userId?: string | null;
  organizationId?: string | null;
  ownershipScope: SimulationOwnershipScope;
  visibilityScope: SimulationVisibilityScope;
};

export async function recordSimulationWorkflowRunAccess(
  input: SimulationWorkflowRunAccessInput,
) {
  return prisma.simulationWorkflowRunAccess.upsert({
    where: {
      workflowId_runId: {
        workflowId: input.workflowId,
        runId: input.runId,
      },
    },
    create: {
      workflowId: input.workflowId,
      runId: input.runId,
      workflowName: input.workflowName,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      userId: input.userId ?? null,
      organizationId: input.organizationId ?? null,
      ownershipScope: input.ownershipScope,
      visibilityScope: input.visibilityScope,
    },
    update: {
      workflowName: input.workflowName,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      userId: input.userId ?? null,
      organizationId: input.organizationId ?? null,
      ownershipScope: input.ownershipScope,
      visibilityScope: input.visibilityScope,
    },
  });
}

export async function findLatestSessionWorkflowRunAccess(sessionId: string) {
  return prisma.simulationWorkflowRunAccess.findFirst({
    where: {
      resourceType: "SESSION",
      resourceId: sessionId,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

const ACTIVE_RUN_REUSE_WINDOW_MS = 5 * 60_000;

export async function findReusableSessionWorkflowRunAccess(params: {
  sessionId: string;
  workflowId: string;
}) {
  const [runAccess, generationJob] = await prisma.$transaction([
    prisma.simulationWorkflowRunAccess.findFirst({
      where: {
        resourceType: "SESSION",
        resourceId: params.sessionId,
        workflowId: params.workflowId,
      },
      orderBy: {
        createdAt: "desc",
      },
    }),
    prisma.simulationGenerationJob.findUnique({
      where: { sessionId: params.sessionId },
      select: { status: true },
    }),
  ]);

  if (!runAccess) {
    return null;
  }

  if (!generationJob) {
    const runAgeMs = Date.now() - runAccess.createdAt.getTime();
    return runAgeMs <= ACTIVE_RUN_REUSE_WINDOW_MS ? runAccess : null;
  }

  if (
    generationJob.status === "completed" ||
    generationJob.status === "error"
  ) {
    return null;
  }

  return runAccess;
}

export async function findWorkflowRunAccessByIds(params: {
  workflowId: string;
  runId: string;
}) {
  return prisma.simulationWorkflowRunAccess.findUnique({
    where: {
      workflowId_runId: {
        workflowId: params.workflowId,
        runId: params.runId,
      },
    },
  });
}
