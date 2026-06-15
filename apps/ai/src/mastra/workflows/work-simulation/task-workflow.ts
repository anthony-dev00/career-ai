import { z } from "zod";
import { init } from "@mastra/inngest";

import { inngest } from "../../inngest";
import { workSimulationLogger } from "../../logger";
import {
  executeDescriptionStep,
  generateChoiceStep,
  generateClassifyStep,
  generateInteractionStep,
  persistChoiceStep as persistChoiceSceneStep,
  persistClassifyStep as persistClassifySceneStep,
  persistInteractionStep as persistInteractionSceneStep,
} from "./runner";
import {
  taskChoiceGenerationSchema,
  taskClassifyGenerationSchema,
  taskDescriptionExecutionSchema,
  taskInteractionGenerationSchema,
  taskSceneStepResultSchema,
  taskWorkflowInputSchema,
  taskWorkflowResultSchema,
} from "./schemas";

const { createStep, createWorkflow } = init(inngest);
export const WORK_SIMULATION_TASK_WORKFLOW_CONCURRENCY = 3;

const WORK_SIMULATION_TASK_WORKFLOW_ID = "work-simulation-task";
const workflowLogger = workSimulationLogger.child({
  workflow: WORK_SIMULATION_TASK_WORKFLOW_ID,
});
const DESCRIPTION_STEP_ID = "generate-description-scene";
const CHOICE_STEP_ID = "generate-choice-scene";
const CLASSIFY_STEP_ID = "generate-classify-scene";
const INTERACTION_STEP_ID = "generate-interaction-scene";
const PERSIST_CHOICE_STEP_ID = "persist-choice-scene";
const PERSIST_CLASSIFY_STEP_ID = "persist-classify-scene";
const PERSIST_INTERACTION_STEP_ID = "persist-interaction-scene";
const AGGREGATE_STEP_ID = "aggregate-work-simulation-task";

function buildRunMeta(runId: string, retryCount: number) {
  return {
    runId,
    retryCount,
  };
}

const descriptionStep = createStep({
  id: DESCRIPTION_STEP_ID,
  inputSchema: taskWorkflowInputSchema,
  outputSchema: taskDescriptionExecutionSchema,
  execute: async ({ inputData, writer, runId, retryCount }) => {
    workflowLogger.info("Generating description scene.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskId: inputData.taskExecution.taskId,
      slot: inputData.taskExecution.slot,
      ...buildRunMeta(runId, retryCount),
    });

    const result = await executeDescriptionStep({
      input: inputData,
      taskExecution: inputData.taskExecution,
      writer,
    });

    workflowLogger.info("Description scene generated.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskId: inputData.taskExecution.taskId,
      slot: inputData.taskExecution.slot,
      status: result.sceneStatus.status,
      ...buildRunMeta(runId, retryCount),
    });

    return {
      ...inputData,
      generationPrompt: result.generationPrompt,
      descriptionDraft: result.descriptionDraft,
      descriptionSceneId: result.descriptionSceneId,
      sceneStatus: result.sceneStatus,
    };
  },
});

const choiceStep = createStep({
  id: CHOICE_STEP_ID,
  inputSchema: taskDescriptionExecutionSchema,
  outputSchema: taskChoiceGenerationSchema,
  execute: async ({ inputData, writer, runId, retryCount }) => {
    workflowLogger.info("Generating choice scene.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskId: inputData.taskExecution.taskId,
      slot: inputData.taskExecution.slot,
      ...buildRunMeta(runId, retryCount),
    });

    const result = await generateChoiceStep({
      input: inputData,
      taskExecution: inputData.taskExecution,
      descriptionDraft: inputData.descriptionDraft,
      writer,
    });

    workflowLogger.info("Choice scene generated.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskId: inputData.taskExecution.taskId,
      slot: inputData.taskExecution.slot,
      status: result.sceneStatus.status,
      ...buildRunMeta(runId, retryCount),
    });

    return result;
  },
});

const classifyStep = createStep({
  id: CLASSIFY_STEP_ID,
  inputSchema: taskDescriptionExecutionSchema,
  outputSchema: taskClassifyGenerationSchema,
  execute: async ({ inputData, writer, runId, retryCount }) => {
    workflowLogger.info("Generating classify scene.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskId: inputData.taskExecution.taskId,
      slot: inputData.taskExecution.slot,
      ...buildRunMeta(runId, retryCount),
    });

    const result = await generateClassifyStep({
      input: inputData,
      taskExecution: inputData.taskExecution,
      descriptionDraft: inputData.descriptionDraft,
      writer,
    });

    workflowLogger.info("Classify scene generated.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskId: inputData.taskExecution.taskId,
      slot: inputData.taskExecution.slot,
      status: result.sceneStatus.status,
      ...buildRunMeta(runId, retryCount),
    });

    return result;
  },
});

const interactionStep = createStep({
  id: INTERACTION_STEP_ID,
  inputSchema: taskDescriptionExecutionSchema,
  outputSchema: taskInteractionGenerationSchema,
  execute: async ({ inputData, writer, runId, retryCount }) => {
    workflowLogger.info("Generating interaction scene.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskId: inputData.taskExecution.taskId,
      slot: inputData.taskExecution.slot,
      ...buildRunMeta(runId, retryCount),
    });

    const result = await generateInteractionStep({
      input: inputData,
      taskExecution: inputData.taskExecution,
      descriptionDraft: inputData.descriptionDraft,
      writer,
    });

    workflowLogger.info("Interaction scene generated.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskId: inputData.taskExecution.taskId,
      slot: inputData.taskExecution.slot,
      status: result.sceneStatus.status,
      ...buildRunMeta(runId, retryCount),
    });

    return result;
  },
});

const persistChoiceStep = createStep({
  id: PERSIST_CHOICE_STEP_ID,
  inputSchema: z.object({
    [CHOICE_STEP_ID]: taskChoiceGenerationSchema,
    [CLASSIFY_STEP_ID]: taskClassifyGenerationSchema,
    [INTERACTION_STEP_ID]: taskInteractionGenerationSchema,
  }),
  outputSchema: taskSceneStepResultSchema,
  execute: async ({ getStepResult, writer }) => {
    const descriptionResult = taskDescriptionExecutionSchema.parse(
      getStepResult(DESCRIPTION_STEP_ID),
    );
    const generatedChoice = taskChoiceGenerationSchema.parse(
      getStepResult(CHOICE_STEP_ID),
    );

    workflowLogger.info("Persisting choice scene.", {
      sessionId: descriptionResult.sessionId,
      userId: descriptionResult.userId,
      taskId: descriptionResult.taskExecution.taskId,
      slot: descriptionResult.taskExecution.slot,
      generationStatus: generatedChoice.sceneStatus.status,
    });

    const result = await persistChoiceSceneStep({
      input: descriptionResult,
      taskExecution: descriptionResult.taskExecution,
      generated: generatedChoice,
      writer,
    });

    workflowLogger.info("Choice scene persisted.", {
      sessionId: descriptionResult.sessionId,
      userId: descriptionResult.userId,
      taskId: descriptionResult.taskExecution.taskId,
      slot: descriptionResult.taskExecution.slot,
      status: result.status,
    });

    return result;
  },
});

const persistClassifyStep = createStep({
  id: PERSIST_CLASSIFY_STEP_ID,
  inputSchema: taskSceneStepResultSchema,
  outputSchema: taskSceneStepResultSchema,
  execute: async ({ getStepResult, writer }) => {
    const descriptionResult = taskDescriptionExecutionSchema.parse(
      getStepResult(DESCRIPTION_STEP_ID),
    );
    const generatedClassify = taskClassifyGenerationSchema.parse(
      getStepResult(CLASSIFY_STEP_ID),
    );

    workflowLogger.info("Persisting classify scene.", {
      sessionId: descriptionResult.sessionId,
      userId: descriptionResult.userId,
      taskId: descriptionResult.taskExecution.taskId,
      slot: descriptionResult.taskExecution.slot,
      generationStatus: generatedClassify.sceneStatus.status,
    });

    const result = await persistClassifySceneStep({
      input: descriptionResult,
      taskExecution: descriptionResult.taskExecution,
      generated: generatedClassify,
      writer,
    });

    workflowLogger.info("Classify scene persisted.", {
      sessionId: descriptionResult.sessionId,
      userId: descriptionResult.userId,
      taskId: descriptionResult.taskExecution.taskId,
      slot: descriptionResult.taskExecution.slot,
      status: result.status,
    });

    return result;
  },
});

const persistInteractionStep = createStep({
  id: PERSIST_INTERACTION_STEP_ID,
  inputSchema: taskSceneStepResultSchema,
  outputSchema: taskSceneStepResultSchema,
  execute: async ({ getStepResult, writer }) => {
    const descriptionResult = taskDescriptionExecutionSchema.parse(
      getStepResult(DESCRIPTION_STEP_ID),
    );
    const generatedInteraction = taskInteractionGenerationSchema.parse(
      getStepResult(INTERACTION_STEP_ID),
    );

    workflowLogger.info("Persisting interaction scene.", {
      sessionId: descriptionResult.sessionId,
      userId: descriptionResult.userId,
      taskId: descriptionResult.taskExecution.taskId,
      slot: descriptionResult.taskExecution.slot,
      generationStatus: generatedInteraction.sceneStatus.status,
    });

    const result = await persistInteractionSceneStep({
      input: descriptionResult,
      taskExecution: descriptionResult.taskExecution,
      generated: generatedInteraction,
      writer,
    });

    workflowLogger.info("Interaction scene persisted.", {
      sessionId: descriptionResult.sessionId,
      userId: descriptionResult.userId,
      taskId: descriptionResult.taskExecution.taskId,
      slot: descriptionResult.taskExecution.slot,
      status: result.status,
    });

    return result;
  },
});

const aggregateStep = createStep({
  id: AGGREGATE_STEP_ID,
  inputSchema: taskSceneStepResultSchema,
  outputSchema: taskWorkflowResultSchema,
  execute: async ({ getStepResult }) => {
    const descriptionResult = taskDescriptionExecutionSchema.parse(
      getStepResult(DESCRIPTION_STEP_ID),
    );
    const choiceResult = taskSceneStepResultSchema.parse(
      getStepResult(PERSIST_CHOICE_STEP_ID),
    );
    const classifyResult = taskSceneStepResultSchema.parse(
      getStepResult(PERSIST_CLASSIFY_STEP_ID),
    );
    const interactionResult = taskSceneStepResultSchema.parse(
      getStepResult(PERSIST_INTERACTION_STEP_ID),
    );

    const result = {
      slot: descriptionResult.taskExecution.slot,
      taskId: descriptionResult.taskExecution.taskId,
      status: "completed" as const,
      sceneResults: [
        descriptionResult.sceneStatus,
        choiceResult,
        classifyResult,
        interactionResult,
      ],
    };

    workflowLogger.info("Task workflow aggregated.", {
      taskId: result.taskId,
      slot: result.slot,
      sceneCount: result.sceneResults.length,
    });

    return result;
  },
});

export const workSimulationTaskWorkflow = createWorkflow({
  id: WORK_SIMULATION_TASK_WORKFLOW_ID,
  inputSchema: taskWorkflowInputSchema,
  outputSchema: taskWorkflowResultSchema,
})
  .then(descriptionStep)
  .parallel([choiceStep, classifyStep, interactionStep])
  .then(persistChoiceStep)
  .then(persistClassifyStep)
  .then(persistInteractionStep)
  .then(aggregateStep)
  .commit();
