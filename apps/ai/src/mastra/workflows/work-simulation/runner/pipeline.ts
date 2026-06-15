import type {
  WorkSimulationRunInput,
  WorkSimulationWriter,
} from "../../../lib/work-simulation/runtime";

import { taskWorkflowInputSchema } from "../schemas";
import { finalizeWorkSimulation } from "./finalize";
import {
  bootstrapWorkSimulation,
  persistWorkSimulationPlan,
  planWorkSimulation,
} from "./planning";
import { executeDescriptionStep } from "./scenes/description";
import { generateChoiceStep, persistChoiceStep } from "./scenes/choice";
import { generateClassifyStep, persistClassifyStep } from "./scenes/classify";
import {
  generateInteractionStep,
  persistInteractionStep,
} from "./scenes/interaction";

export async function executeWorkSimulationGeneratorPipeline(params: {
  input: WorkSimulationRunInput;
  writer?: WorkSimulationWriter;
}) {
  const bootstrap = await bootstrapWorkSimulation(params.input, params.writer);
  const planned = await planWorkSimulation(bootstrap, params.writer);
  const executionPlan = await persistWorkSimulationPlan(planned, params.writer);

  for (const taskExecution of executionPlan.taskExecutions) {
    const taskInput = taskWorkflowInputSchema.parse({
      sessionId: executionPlan.sessionId,
      userId: executionPlan.userId,
      organizationId: executionPlan.organizationId,
      cluster: executionPlan.cluster,
      role: executionPlan.role,
      taskCount: executionPlan.taskCount,
      isGenerated: executionPlan.isGenerated,
      skipBilling: executionPlan.skipBilling,
      notifyCompletionEmail: executionPlan.notifyCompletionEmail,
      ownershipScope: executionPlan.ownershipScope,
      visibilityScope: executionPlan.visibilityScope,
      pdfContext: executionPlan.pdfContext,
      plan: executionPlan.plan,
      taskExecution,
    });

    const description = await executeDescriptionStep({
      input: taskInput,
      taskExecution,
      writer: params.writer,
    });

    const generatedChoice = await generateChoiceStep({
      input: taskInput,
      taskExecution,
      descriptionDraft: description.descriptionDraft,
      writer: params.writer,
    });
    await persistChoiceStep({
      input: taskInput,
      taskExecution,
      generated: generatedChoice,
      writer: params.writer,
    });

    const generatedClassify = await generateClassifyStep({
      input: taskInput,
      taskExecution,
      descriptionDraft: description.descriptionDraft,
      writer: params.writer,
    });
    await persistClassifyStep({
      input: taskInput,
      taskExecution,
      generated: generatedClassify,
      writer: params.writer,
    });

    const generatedInteraction = await generateInteractionStep({
      input: taskInput,
      taskExecution,
      descriptionDraft: description.descriptionDraft,
      writer: params.writer,
    });
    await persistInteractionStep({
      input: taskInput,
      taskExecution,
      generated: generatedInteraction,
      writer: params.writer,
    });
  }

  return finalizeWorkSimulation({
    input: executionPlan,
    writer: params.writer,
  });
}

