import {
  ReadyMadeWorkSimulationBlueprintSchema,
  type ReadyMadeTaskBlueprint,
  type ReadyMadeWorkSimulationBlueprint,
} from "@thorneai/types/simulations";

import {
  createChoiceSceneAgent,
  createClassifySceneAgent,
  createDescriptionSceneAgent,
  createInteractionSceneAgent,
  createWorkSimulationPlannerAgent,
} from "../../../agents/work-simulation";
import { runStructuredAgent } from "../agent-runner";
import {
  createRawWorkSimulationPlanSchema,
  rawChoiceSceneDraftSchema,
  rawClassifySceneDraftSchema,
  rawDescriptionSceneDraftSchema,
  rawInteractionSceneDraftSchema,
  type DescriptionSceneDraft,
  type PlannedTask,
  type WorkSimulationPlan,
} from "./agent-schemas";
import {
  getDefaultInteractionLimits,
  normalizeInteractionContent,
} from "./interaction-content";
import {
  normalizeChoiceSceneDraft,
  normalizeClassifySceneDraft,
  normalizeDescriptionSceneDraft,
  normalizeInteractionSceneDraft,
  normalizeWorkSimulationPlan,
} from "./output-normalization";
import { queueSceneQualityEvaluation } from "../evals";
import { buildPlannerPrompt } from "./planner-prompt";
import {
  buildChoicePrompt,
  buildClassifyPrompt,
  buildDescriptionPrompt,
  buildInteractionPrompt,
} from "./scene-prompts";
import { searchPdfContext, type PdfContextMatch } from "../search/search-pdf-context";
import { selectVoiceForPersona } from "../search/voices";
import {
  InteractionSceneContentSchema,
  type InteractionSceneContent,
} from "../types/tasks";
import {
  buildChoiceAgentTools,
  buildClassifyAgentTools,
  buildDescriptionAgentTools,
  buildInteractionAgentTools,
  buildPlanningAgentTools,
} from "../../../tools/work-simulation/agent-tools";
import { workSimulationLogger } from "../../../logger";
import type { SimulationGenerationState } from "../types/session";

function createPlanningState(cluster: string, role: string): SimulationGenerationState {
  const now = new Date().toISOString();

  return {
    session: {
      id: "ready-made-template",
      cluster,
      role,
      name: null,
      description: null,
      goal: null,
      overallScore: null,
      createdAt: now,
      updatedAt: now,
    },
    tasks: [],
    status: {
      phase: "idle",
      message: null,
    },
  };
}

export async function buildPrefetchedPdfContext(cluster: string, role: string) {
  const query = [cluster, role].filter(Boolean).join(" ").trim();
  if (!query.length) {
    return [] satisfies PdfContextMatch[];
  }

  try {
    const result = await searchPdfContext(query, { topK: 6 });
    return result.matches;
  } catch (error) {
    workSimulationLogger.warn("[Mastra][work-simulation] Ready-made PDF prefetch failed.", { error });
    return [] satisfies PdfContextMatch[];
  }
}

export async function generateReadyMadeDescriptionDraft(params: {
  cluster: string;
  role: string;
  session: WorkSimulationPlan["session"];
  task: PlannedTask;
  pdfContext: PdfContextMatch[];
}) {
  const agent = createDescriptionSceneAgent(
    buildDescriptionAgentTools({
      cluster: params.cluster,
      role: params.role,
    }),
  );

  const prompt = buildDescriptionPrompt({
    cluster: params.cluster,
    role: params.role,
    session: params.session,
    task: params.task,
    pdfContext: params.pdfContext,
  });

  const draft = await runStructuredAgent({
    agent,
    prompt,
    schema: rawDescriptionSceneDraftSchema,
    serviceName: "Ready-made description scene agent",
  });

  const normalizedDraft = normalizeDescriptionSceneDraft({
    raw: draft,
    task: params.task,
  });

  queueSceneQualityEvaluation({
    sceneType: "DESCRIPTION",
    prompt,
    outputText: [
      normalizedDraft.title,
      normalizedDraft.description,
      normalizedDraft.markdown,
    ].join("\n\n"),
    cluster: params.cluster,
    role: params.role,
    taskReference: params.task.reference,
    taskId: `ready-made:${params.task.reference}`,
    sessionId: "ready-made-template",
  });

  return normalizedDraft;
}

export async function generateReadyMadeChoiceDraft(params: {
  cluster: string;
  role: string;
  session: WorkSimulationPlan["session"];
  task: PlannedTask;
  description: DescriptionSceneDraft;
}) {
  const agent = createChoiceSceneAgent(buildChoiceAgentTools());
  const prompt = buildChoicePrompt({
    cluster: params.cluster,
    role: params.role,
    session: params.session,
    task: params.task,
    description: params.description,
  });
  const draft = await runStructuredAgent({
    agent,
    prompt,
    schema: rawChoiceSceneDraftSchema,
    serviceName: "Ready-made choice scene agent",
  });

  const normalizedDraft = normalizeChoiceSceneDraft({
    raw: draft,
    task: params.task,
    description: params.description,
  });

  const choiceSummary = normalizedDraft.content.stages
    .map((stage) => {
      const options = stage.options.map((option) => option.label).join(" | ");
      return `${stage.question}: ${options}`;
    })
    .join("\n");

  queueSceneQualityEvaluation({
    sceneType: "CHOICE",
    prompt,
    outputText: [
      normalizedDraft.title,
      normalizedDraft.description,
      choiceSummary,
    ].join("\n\n"),
    cluster: params.cluster,
    role: params.role,
    taskReference: params.task.reference,
    taskId: `ready-made:${params.task.reference}`,
    sessionId: "ready-made-template",
  });

  return normalizedDraft;
}

export async function generateReadyMadeClassifyDraft(params: {
  cluster: string;
  role: string;
  session: WorkSimulationPlan["session"];
  task: PlannedTask;
  description: DescriptionSceneDraft;
}) {
  const agent = createClassifySceneAgent(buildClassifyAgentTools());
  const prompt = buildClassifyPrompt({
    cluster: params.cluster,
    role: params.role,
    session: params.session,
    task: params.task,
    description: params.description,
  });
  const draft = await runStructuredAgent({
    agent,
    prompt,
    schema: rawClassifySceneDraftSchema,
    serviceName: "Ready-made classify scene agent",
  });

  const normalizedDraft = normalizeClassifySceneDraft({
    raw: draft,
    task: params.task,
    description: params.description,
  });

  const classifySummary = [
    `Bins: ${normalizedDraft.content.bins.map((bin) => bin.name).join("; ")}`,
    `Items: ${normalizedDraft.content.items.map((item) => item.name).join("; ")}`,
  ].join("\n");

  queueSceneQualityEvaluation({
    sceneType: "CLASSIFY",
    prompt,
    outputText: [
      normalizedDraft.title,
      normalizedDraft.description,
      classifySummary,
    ].join("\n\n"),
    cluster: params.cluster,
    role: params.role,
    taskReference: params.task.reference,
    taskId: `ready-made:${params.task.reference}`,
    sessionId: "ready-made-template",
  });

  return normalizedDraft;
}

export async function generateReadyMadeInteractionDraft(params: {
  cluster: string;
  role: string;
  session: WorkSimulationPlan["session"];
  task: PlannedTask;
  description: DescriptionSceneDraft;
  pdfContext: PdfContextMatch[];
}) {
  const agent = createInteractionSceneAgent(
    buildInteractionAgentTools({
      cluster: params.cluster,
      role: params.role,
    }),
  );

  const prompt = buildInteractionPrompt({
    cluster: params.cluster,
    role: params.role,
    session: params.session,
    task: params.task,
    description: params.description,
    pdfContext: params.pdfContext,
  });

  const draft = await runStructuredAgent({
    agent,
    prompt,
    schema: rawInteractionSceneDraftSchema,
    serviceName: "Ready-made interaction scene agent",
  });

  const normalizedDraft = normalizeInteractionSceneDraft({
    raw: draft,
    task: params.task,
  });

  let resolvedContent: InteractionSceneContent = InteractionSceneContentSchema.parse(
    normalizedDraft.content,
  );
  if (!resolvedContent.persona.voice?.voiceId) {
    const selectedVoice = await selectVoiceForPersona(null);
    resolvedContent = {
      ...resolvedContent,
      persona: {
        ...resolvedContent.persona,
        voice: {
          voiceId: selectedVoice.voiceId,
          modelId: selectedVoice.modelId,
          cadence: null,
          energy: null,
        },
      },
    };
  }

  const normalizedInput = {
    ...resolvedContent,
    briefing: {
      ...resolvedContent.briefing,
      summary: resolvedContent.briefing.summary ?? null,
      setting: resolvedContent.briefing.setting ?? null,
    },
    rubric:
      resolvedContent.rubric.map((item) => ({
        ...item,
        name: null,
        label: null,
      })),
  };

  const normalizedContent = InteractionSceneContentSchema.parse(
    normalizeInteractionContent(
      normalizedInput as unknown as Parameters<typeof normalizeInteractionContent>[0],
      getDefaultInteractionLimits(),
    ),
  );

  const interactionSummary = [
    normalizedDraft.title,
    normalizedDraft.description,
    normalizedContent.briefing.opening,
    normalizedContent.objectives.map((entry) => entry.label).join("; "),
  ].join("\n");

  queueSceneQualityEvaluation({
    sceneType: "INTERACTION",
    prompt,
    outputText: interactionSummary,
    cluster: params.cluster,
    role: params.role,
    taskReference: params.task.reference,
    taskId: `ready-made:${params.task.reference}`,
    sessionId: "ready-made-template",
  });

  return {
    title: normalizedDraft.title,
    description: normalizedDraft.description,
    content: normalizedContent,
  };
}

export function buildReadyMadeTaskBlueprint(params: {
  description: DescriptionSceneDraft;
  choice: Awaited<ReturnType<typeof generateReadyMadeChoiceDraft>>;
  classify: Awaited<ReturnType<typeof generateReadyMadeClassifyDraft>>;
  interaction: Awaited<ReturnType<typeof generateReadyMadeInteractionDraft>>;
  task: PlannedTask;
}): ReadyMadeTaskBlueprint {
  return {
    name: params.task.name,
    description: params.task.description,
    goal: params.task.goal,
    scenes: [
      {
        type: "DESCRIPTION",
        title: params.description.title,
        description: params.description.description,
        markdown: params.description.markdown,
      },
      {
        type: "CHOICE",
        title: params.choice.title,
        description: params.choice.description,
        content: params.choice.content,
      },
      {
        type: "CLASSIFY",
        title: params.classify.title,
        description: params.classify.description,
        content: params.classify.content,
      },
      {
        type: "INTERACTION",
        title: params.interaction.title,
        description: params.interaction.description,
        content: params.interaction.content,
      },
    ],
  };
}

export async function generateReadyMadeWorkSimulationPlan(params: {
  cluster: string;
  role: string;
  taskCount: number;
}) {
  const logger = workSimulationLogger.child({
    workflow: "ready-made-work-simulation-generator-workflow",
    cluster: params.cluster,
    role: params.role,
  });
  const startedAt = Date.now();

  logger.info("Starting ready-made planning stage.", {
    taskCount: params.taskCount,
  });

  const state = createPlanningState(params.cluster, params.role);
  const pdfContext = await buildPrefetchedPdfContext(params.cluster, params.role);
  logger.info("Ready-made PDF context prepared.", {
    matches: pdfContext.length,
  });

  const plannerAgent = createWorkSimulationPlannerAgent(
    buildPlanningAgentTools({
      cluster: params.cluster,
      role: params.role,
    }),
  );

  const rawPlan = await runStructuredAgent({
    agent: plannerAgent,
    prompt: buildPlannerPrompt({
      cluster: params.cluster,
      role: params.role,
      taskCount: params.taskCount,
      state,
      pdfContext,
    }),
    schema: createRawWorkSimulationPlanSchema(params.taskCount),
    serviceName: "Ready-made work simulation planner",
  });

  const plan = normalizeWorkSimulationPlan({
    raw: rawPlan,
    taskCount: params.taskCount,
    cluster: params.cluster,
    role: params.role,
    state,
  });

  logger.info("Ready-made planning stage completed.", {
    plannedTasks: plan.tasks.length,
    elapsedMs: Date.now() - startedAt,
  });

  return {
    plan,
    pdfContext,
  };
}

export function assembleReadyMadeWorkSimulationBlueprint(params: {
  cluster: string;
  role: string;
  session: WorkSimulationPlan["session"];
  tasks: Array<{ slot: number; taskBlueprint: ReadyMadeTaskBlueprint }>;
}): ReadyMadeWorkSimulationBlueprint {
  const orderedTasks = [...params.tasks]
    .sort((left, right) => left.slot - right.slot)
    .map((entry) => entry.taskBlueprint);

  return ReadyMadeWorkSimulationBlueprintSchema.parse({
    session: {
      cluster: params.cluster,
      role: params.role,
      name: params.session.name,
      description: params.session.description,
      goal: params.session.goal,
    },
    tasks: orderedTasks,
  });
}

export async function generateReadyMadeWorkSimulationBlueprint(params: {
  cluster: string;
  role: string;
  taskCount: number;
}) {
  const logger = workSimulationLogger.child({
    workflow: "ready-made-work-simulation-generator-workflow",
    cluster: params.cluster,
    role: params.role,
  });

  logger.info("Starting ready-made blueprint generation.", {
    taskCount: params.taskCount,
  });

  const { plan, pdfContext } = await generateReadyMadeWorkSimulationPlan({
    cluster: params.cluster,
    role: params.role,
    taskCount: params.taskCount,
  });
  logger.info("Ready-made plan generated.", {
    plannedTasks: plan.tasks.length,
  });

  const tasks: ReadyMadeTaskBlueprint[] = [];

  for (const [index, task] of plan.tasks.entries()) {
    logger.info("Generating ready-made task scenes.", {
      taskReference: task.reference,
      slot: index + 1,
    });

    const description = await generateReadyMadeDescriptionDraft({
      cluster: params.cluster,
      role: params.role,
      session: plan.session,
      task,
      pdfContext,
    });

    const choice = await generateReadyMadeChoiceDraft({
      cluster: params.cluster,
      role: params.role,
      session: plan.session,
      task,
      description,
    });

    const classify = await generateReadyMadeClassifyDraft({
      cluster: params.cluster,
      role: params.role,
      session: plan.session,
      task,
      description,
    });

    const interaction = await generateReadyMadeInteractionDraft({
      cluster: params.cluster,
      role: params.role,
      session: plan.session,
      task,
      description,
      pdfContext,
    });

    tasks.push(
      buildReadyMadeTaskBlueprint({
        description,
        choice,
        classify,
        interaction,
        task,
      }),
    );

    logger.info("Ready-made task scenes generated.", {
      taskReference: task.reference,
      slot: index + 1,
    });
  }

  const blueprint = assembleReadyMadeWorkSimulationBlueprint({
    cluster: params.cluster,
    role: params.role,
    session: plan.session,
    tasks: tasks.map((taskBlueprint, index) => ({
      slot: index + 1,
      taskBlueprint,
    })),
  });

  logger.info("Ready-made blueprint generation complete.", {
    tasks: blueprint.tasks.length,
  });

  return {
    blueprint,
    plan,
  };
}
