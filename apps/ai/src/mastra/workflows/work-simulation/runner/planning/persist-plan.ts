import type { WorkSimulationWriter } from "../../../../lib/work-simulation/runtime";
import type {
  PlannedTask,
  WorkSimulationPlan,
} from "../../../../lib/work-simulation/generation/agent-schemas";

import {
  refreshContextState,
  updateContextStatus,
} from "../../../../lib/work-simulation/persistence/job-state";
import {
  createSimulationTasks,
  updateSessionMetadata,
  updateSimulationTaskMetadata,
} from "../../../../lib/work-simulation/persistence/scene-repository";
import { createGenerationContext } from "../../../../lib/work-simulation/runtime-context";
import type {
  BootstrapData,
  ExecutionPlanData,
  PlannedData,
  TaskExecutionData,
} from "../types";

function resolveSessionMetadata(
  current: BootstrapData["state"]["session"],
  planned: WorkSimulationPlan["session"],
) {
  return {
    name: current.name?.trim().length ? current.name : planned.name,
    description:
      current.description?.trim().length ? current.description : planned.description,
    goal: current.goal?.trim().length ? current.goal : planned.goal,
  };
}

function resolveTaskMetadata(
  current: BootstrapData["state"]["tasks"][number],
  planned: PlannedTask,
) {
  return {
    name: current.name?.trim().length ? current.name : planned.name,
    description:
      current.description?.trim().length ? current.description : planned.description,
    goal: current.goal?.trim().length ? current.goal : planned.goal,
  };
}

export async function persistWorkSimulationPlan(
  planned: PlannedData,
  writer?: WorkSimulationWriter,
): Promise<ExecutionPlanData> {
  const context = await createGenerationContext({
    input: planned,
    state: planned.state,
    pdfContext: planned.pdfContext,
  });

  await updateContextStatus(
    context,
    "tasks",
    writer,
    "Persisting session plan and task records...",
  );

  const sessionMetadata = resolveSessionMetadata(
    planned.state.session,
    planned.plan.session,
  );

  if (
    planned.state.session.name !== sessionMetadata.name ||
    planned.state.session.description !== sessionMetadata.description ||
    planned.state.session.goal !== sessionMetadata.goal
  ) {
    await updateSessionMetadata(planned.sessionId, sessionMetadata);
  }

  const existingTasks = planned.state.tasks.slice(0, planned.taskCount);
  const taskMetadataUpdates = existingTasks
    .map((existingTask, slot) => {
      const plannedTask = planned.plan.tasks[slot];
      if (!existingTask || !plannedTask) {
        return null;
      }

      const metadata = resolveTaskMetadata(existingTask, plannedTask);
      if (
        existingTask.name === metadata.name &&
        existingTask.description === metadata.description &&
        existingTask.goal === metadata.goal
      ) {
        return null;
      }

      return {
        taskId: existingTask.id,
        metadata,
      };
    })
    .filter(
      (
        entry,
      ): entry is {
        taskId: string;
        metadata: { name: string; description: string; goal: string };
      } => entry !== null,
    );

  if (taskMetadataUpdates.length > 0) {
    await Promise.all(
      taskMetadataUpdates.map((entry) =>
        updateSimulationTaskMetadata(entry.taskId, entry.metadata),
      ),
    );
  }

  const missingTaskPlans = planned.plan.tasks.slice(existingTasks.length);
  const createdTasks =
    missingTaskPlans.length === 0
      ? []
      : await createSimulationTasks(planned.sessionId, {
          tasks: missingTaskPlans.map((task) => ({
            reference: task.reference,
            name: task.name,
            description: task.description,
            goal: task.goal,
          })),
        });

  const taskExecutions: TaskExecutionData[] = planned.plan.tasks.map(
    (task, slot) => {
      const existingTask = existingTasks[slot];
      if (existingTask) {
        return {
          ...task,
          slot,
          taskId: existingTask.id,
        };
      }

      const createdTask = createdTasks[slot - existingTasks.length];
      if (!createdTask) {
        throw new Error(
          `Unable to resolve task id for slot ${slot} (${task.reference}).`,
        );
      }

      return {
        ...task,
        slot,
        taskId: createdTask.taskId,
      };
    },
  );

  const nextState = {
    ...context.state,
    session: {
      ...context.state.session,
      name: sessionMetadata.name,
      description: sessionMetadata.description,
      goal: sessionMetadata.goal,
    },
    tasks: planned.plan.tasks.map((plannedTask, slot) => {
      const existingTask = existingTasks[slot];
      if (existingTask) {
        const metadata = resolveTaskMetadata(existingTask, plannedTask);
        return {
          ...existingTask,
          name: metadata.name,
          description: metadata.description,
          goal: metadata.goal,
        };
      }

      const createdTask = createdTasks[slot - existingTasks.length];
      return {
        id: createdTask?.taskId ?? taskExecutions[slot].taskId,
        sessionId: planned.sessionId,
        name: plannedTask.name,
        description: plannedTask.description,
        goal: plannedTask.goal,
        createdAt: (createdTask?.createdAt ?? new Date()).toISOString(),
        updatedAt: (createdTask?.updatedAt ?? new Date()).toISOString(),
        scenes: [],
      };
    }),
  };

  await refreshContextState(
    context,
    "tasks",
    writer,
    "Task plan persisted.",
    nextState,
  );

  return {
    sessionId: planned.sessionId,
    userId: planned.userId,
    organizationId: planned.organizationId,
    cluster: planned.cluster,
    role: planned.role,
    taskCount: planned.taskCount,
    isGenerated: planned.isGenerated,
    skipBilling: planned.skipBilling,
    notifyCompletionEmail: planned.notifyCompletionEmail,
    ownershipScope: planned.ownershipScope,
    visibilityScope: planned.visibilityScope,
    pdfContext: planned.pdfContext,
    plan: planned.plan,
    taskExecutions,
  };
}

