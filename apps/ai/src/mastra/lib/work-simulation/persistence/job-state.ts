import {
  prisma,
  type Prisma,
  type SimulationJobPhase,
} from "@thorneai/db";

import {
  writeWorkSimulationStateEvent,
  writeWorkSimulationStatusEvent,
} from "../streaming";
import type {
  GenerationContext,
  WorkSimulationWriter,
} from "../runtime";
import type { SimulationGenerationState } from "../types/session";
import {
  loadSimulationState,
} from "./load-state";
import { slugify } from "../generation/utils";
import { writeGenerationStateCache } from "./state-cache";

function normalizeJobPhase(
  phase: GenerationContext["state"]["status"]["phase"],
): SimulationJobPhase {
  if (phase === "paused") {
    return "scenes";
  }

  return phase;
}

function referencesToRecord(map: Map<string, string>) {
  return Object.fromEntries(map.entries());
}

export function syncReferences(context: GenerationContext) {
  context.state.tasks.forEach((task) => {
    if (!context.references.tasks.has(task.id)) {
      context.references.tasks.set(task.id, task.id);
    }

    const taskSlug = slugify(task.name ?? task.id);
    if (!context.references.tasks.has(taskSlug)) {
      context.references.tasks.set(taskSlug, task.id);
    }

    task.scenes.forEach((scene) => {
      if (!context.references.scenes.has(scene.id)) {
        context.references.scenes.set(scene.id, scene.id);
      }

      const sceneSlug = slugify(scene.title ?? scene.id);
      if (!context.references.scenes.has(sceneSlug)) {
        context.references.scenes.set(sceneSlug, scene.id);
      }
    });
  });
}

export async function persistGenerationContext(context: GenerationContext) {
  await prisma.simulationGenerationJob.upsert({
    where: { sessionId: context.sessionId },
    create: {
      sessionId: context.sessionId,
      userId: context.userId,
      phase: normalizeJobPhase(context.state.status.phase),
      status: context.status,
      message: context.state.status.message ?? null,
      error: context.error ?? null,
      attempt: context.attempt,
      state: context.state as unknown as Prisma.InputJsonValue,
      references: {
        tasks: referencesToRecord(context.references.tasks),
        scenes: referencesToRecord(context.references.scenes),
      } as Prisma.InputJsonValue,
      completedAt: context.completedAt ?? null,
    },
    update: {
      phase: normalizeJobPhase(context.state.status.phase),
      status: context.status,
      message: context.state.status.message ?? null,
      error: context.error ?? null,
      attempt: context.attempt,
      state: context.state as unknown as Prisma.InputJsonValue,
      references: {
        tasks: referencesToRecord(context.references.tasks),
        scenes: referencesToRecord(context.references.scenes),
      } as Prisma.InputJsonValue,
      completedAt: context.completedAt ?? null,
    },
  });

  writeGenerationStateCache({
    sessionId: context.sessionId,
    userId: context.userId,
    state: context.state,
  });
}

export async function emitContextState(
  context: GenerationContext,
  writer?: WorkSimulationWriter,
  status?: "started" | "running" | "completed" | "error",
) {
  let resolvedStatus = status;

  if (!resolvedStatus) {
    if (context.status === "error") {
      resolvedStatus = "error";
    } else if (context.status === "completed") {
      resolvedStatus = "completed";
    } else {
      resolvedStatus = "running";
    }
  }

  await writeWorkSimulationStatusEvent(writer, {
    sessionId: context.sessionId,
    status: resolvedStatus,
    phase: context.state.status.phase,
    message: context.state.status.message ?? null,
  });

  await writeWorkSimulationStateEvent(writer, {
    sessionId: context.sessionId,
    state: context.state,
  });
}

export async function refreshContextState(
  context: GenerationContext,
  phase: GenerationContext["state"]["status"]["phase"],
  writer?: WorkSimulationWriter,
  message?: string,
  nextState?: SimulationGenerationState,
) {
  const updated =
    nextState ??
    (await loadSimulationState(context.sessionId, context.userId));
  if (!updated) {
    throw new Error(
      `Missing simulation state for session "${context.sessionId}" during refresh.`,
    );
  }

  context.state = {
    ...updated,
    status: {
      phase,
      message: message ?? updated.status.message ?? null,
    },
  };

  syncReferences(context);
  await persistGenerationContext(context);
  await emitContextState(context, writer);
}

export async function updateContextStatus(
  context: GenerationContext,
  phase: GenerationContext["state"]["status"]["phase"],
  writer?: WorkSimulationWriter,
  message?: string,
) {
  context.state = {
    ...context.state,
    status: {
      phase,
      message: message ?? context.state.status.message ?? null,
    },
  };

  await persistGenerationContext(context);
  await emitContextState(context, writer);
}
