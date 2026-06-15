import {
  choiceSceneDraftSchema,
  classifySceneDraftSchema,
  descriptionSceneDraftSchema,
  interactionSceneDraftSchema,
  type ChoiceSceneDraft,
  type ClassifySceneDraft,
  type DescriptionSceneDraft,
  type InteractionSceneDraft,
  type PlannedTask,
  type RawChoiceSceneDraft,
  type RawClassifySceneDraft,
  type RawDescriptionSceneDraft,
  type RawInteractionSceneDraft,
  type RawPlannedTask,
  type RawWorkSimulationPlan,
  type WorkSimulationPlan,
  workSimulationPlanSchema,
} from "./agent-schemas";
import type { SimulationGenerationState } from "../types/session";
import {
  getDefaultInteractionLimits,
  interactionContentInputSchema,
  normalizeInteractionContent,
} from "./interaction-content";
import { slugify } from "./utils";

export const WORK_SIMULATION_OUTPUT_TARGETS = {
  sessionName: { min: 3, max: 60 },
  sessionDescription: { min: 20, max: 180 },
  sessionGoal: { min: 8, max: 180 },
  taskReference: { min: 3, max: 40 },
  taskName: { min: 3, max: 90 },
  taskDescription: { min: 16, max: 220 },
  taskGoal: { min: 8, max: 180 },
  pdfQueries: { min: 1, max: 3 },
  imageQueries: { min: 3, max: 6 },
  dayInLifeMoments: { min: 3, max: 6 },
  walkthroughSteps: { min: 4, max: 8 },
  focusPoints: { min: 4, max: 8 },
  vocabulary: { min: 3, max: 8 },
  referenceFacts: { min: 6, max: 14 },
  questionThemes: { min: 3, max: 8 },
  stageGoals: { min: 1, max: 3 },
  binThemes: { min: 2, max: 3 },
  interactionObjectives: { min: 2, max: 4 },
  completionSummary: { min: 12, max: 240 },
  anchors: { min: 5, max: 12 },
  imageQueriesUsed: { min: 2, max: 8 },
  descriptionReferenceFacts: { min: 6, max: 16 },
  glossary: { min: 4, max: 14 },
  questionBank: { min: 4, max: 14 },
  choiceStages: { min: 1, max: 3 },
  choiceOptions: { min: 4, max: 5 },
  classifyBins: { min: 2, max: 3 },
  classifyItems: { min: 5, max: 8 },
} as const;

function cleanedString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length ? trimmed : null;
}

/**
 * Like `cleanedString` but preserves newline structure.
 * - Collapses horizontal whitespace (spaces/tabs) on each line
 * - Preserves single and double newlines (markdown block boundaries)
 * - Collapses 3+ consecutive newlines to exactly 2 (one blank line)
 * - Converts literal `\n` text (escaped in JSON) to real newlines
 */
function cleanedMarkdown(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  let text = value;

  // Convert literal backslash-n sequences to real newlines
  text = text.replace(/\\n/g, "\n");

  // Normalize each line: collapse horizontal whitespace, trim trailing spaces
  text = text
    .split("\n")
    .map((line) => line.replace(/[\t ]+/g, " ").trim())
    .join("\n");

  // Collapse 3+ consecutive newlines to exactly 2 (one blank line separator)
  text = text.replace(/\n{3,}/g, "\n\n");

  text = text.trim();
  return text.length ? text : null;
}

function fitText(
  value: unknown,
  fallback: string,
  bounds: { min: number; max: number },
) {
  let resolved = cleanedString(value) ?? fallback.trim();
  if (resolved.length < bounds.min) {
    resolved = `${resolved} ${fallback}`.trim();
  }
  if (resolved.length > bounds.max) {
    resolved = resolved.slice(0, bounds.max).trimEnd();
  }
  return resolved;
}

/**
 * Like `fitText` but preserves newline/block structure for multi-line
 * markdown content.
 */
function fitMarkdown(
  value: unknown,
  fallback: string,
  bounds: { min: number; max: number },
) {
  let resolved = cleanedMarkdown(value) ?? fallback.trim();
  if (resolved.length < bounds.min) {
    resolved = `${resolved}\n\n${fallback}`.trim();
  }
  if (resolved.length > bounds.max) {
    resolved = resolved.slice(0, bounds.max).trimEnd();
  }
  return resolved;
}

function cleanedStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const results: string[] = [];
  for (const item of value) {
    const normalized = cleanedString(item);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    results.push(normalized);
  }

  return results;
}

function fillStringList(params: {
  current: unknown;
  fallbacks: string[];
  min: number;
  max: number;
  generator: (index: number, current: string[]) => string;
}) {
  const seen = new Set<string>();
  const results: string[] = [];

  for (const source of [
    ...cleanedStringArray(params.current),
    ...(params.fallbacks
      .map((item) => cleanedString(item))
      .filter(Boolean) as string[]),
  ]) {
    if (seen.has(source)) {
      continue;
    }
    seen.add(source);
    results.push(source);
    if (results.length >= params.max) {
      return results;
    }
  }

  while (results.length < params.min) {
    const generated = cleanedString(params.generator(results.length, results));
    if (!generated) {
      break;
    }

    const candidate = seen.has(generated)
      ? `${generated} ${results.length + 1}`
      : generated;
    if (seen.has(candidate)) {
      break;
    }
    seen.add(candidate);
    results.push(candidate);
  }

  return results.slice(0, params.max);
}

function ensureUniqueReference(base: string, slot: number, seen: Set<string>) {
  let candidate = slugify(base) || `task-${slot + 1}`;
  if (candidate.length < WORK_SIMULATION_OUTPUT_TARGETS.taskReference.min) {
    candidate = `task-${slot + 1}`;
  }
  candidate = candidate.slice(
    0,
    WORK_SIMULATION_OUTPUT_TARGETS.taskReference.max,
  );

  let unique = candidate;
  let suffix = 2;
  while (seen.has(unique)) {
    const next = `${candidate}-${suffix}`.slice(
      0,
      WORK_SIMULATION_OUTPUT_TARGETS.taskReference.max,
    );
    unique = next;
    suffix += 1;
  }

  seen.add(unique);
  return unique;
}

function buildDefaultTaskName(
  slot: number,
  role: string | null,
  cluster: string | null,
) {
  const subject = role ?? cluster ?? "Work role";
  return `${subject} practice ${slot + 1}`;
}

function buildDefaultTaskDescription(
  taskName: string,
  role: string | null,
  cluster: string | null,
) {
  return `Practice the key workflow steps, decisions, and communication needed for ${taskName.toLowerCase()} in ${role ?? cluster ?? "this role"}.`;
}

function buildDefaultTaskGoal(taskName: string) {
  return `Complete ${taskName.toLowerCase()} with clear steps and a correct outcome.`;
}

function buildDefaultReferenceFacts(taskName: string, role: string | null) {
  return [
    `${taskName} follows a clear sequence of steps from start to finish.`,
    `The learner should focus on the main goal before extra details.`,
    `Clear wording helps the ${role ?? "team"} understand the next step.`,
    `Accurate information matters before a decision or handoff is made.`,
    `The safest next action should match the established workflow.`,
    `A short confirmation at the end keeps the task complete and on track.`,
  ];
}

function buildDefaultFocusPoints(taskName: string) {
  return [
    `${taskName} goal`,
    "Correct next step",
    "Clear communication",
    "Accurate handoff",
  ];
}

function buildDefaultQuestionThemes(taskName: string) {
  return [
    `Best next step for ${taskName.toLowerCase()}`,
    "Clear handoff wording",
    "Checking accuracy before action",
  ];
}

function buildDefaultVocabulary(role: string | null) {
  return [role ?? "workflow", "priority", "handoff", "next step"];
}

function normalizePlannedTask(params: {
  rawTask: Partial<RawPlannedTask>;
  slot: number;
  taskCount: number;
  cluster: string | null;
  role: string | null;
  state?: SimulationGenerationState | null;
  seenReferences: Set<string>;
}) {
  const existingTask = params.state?.tasks[params.slot];
  const fallbackTaskName =
    cleanedString(params.rawTask?.name) ??
    cleanedString(existingTask?.name) ??
    buildDefaultTaskName(params.slot, params.role, params.cluster);
  const taskName = fitText(
    params.rawTask?.name,
    fallbackTaskName,
    WORK_SIMULATION_OUTPUT_TARGETS.taskName,
  );
  const taskDescription = fitText(
    params.rawTask?.description,
    cleanedString(existingTask?.description) ??
      buildDefaultTaskDescription(taskName, params.role, params.cluster),
    WORK_SIMULATION_OUTPUT_TARGETS.taskDescription,
  );
  const taskGoal = fitText(
    params.rawTask?.goal,
    cleanedString(existingTask?.goal) ?? buildDefaultTaskGoal(taskName),
    WORK_SIMULATION_OUTPUT_TARGETS.taskGoal,
  );
  const reference = ensureUniqueReference(
    cleanedString(params.rawTask?.reference) ?? taskName,
    params.slot,
    params.seenReferences,
  );

  const pdfQueries = fillStringList({
    current: params.rawTask?.retrieval?.pdfQueries,
    fallbacks: [
      `${params.role ?? taskName} workflow`,
      `${taskName} checklist`,
      `${params.cluster ?? params.role ?? taskName} best practices`,
    ],
    min: WORK_SIMULATION_OUTPUT_TARGETS.pdfQueries.min,
    max: WORK_SIMULATION_OUTPUT_TARGETS.pdfQueries.max,
    generator: (index) => `${taskName} reference ${index + 1}`,
  });

  const imageQueries = fillStringList({
    current: params.rawTask?.retrieval?.imageQueries,
    fallbacks: [
      `${params.role ?? taskName} at work`,
      `${taskName} workflow`,
      `${params.cluster ?? params.role ?? taskName} workplace`,
    ],
    min: WORK_SIMULATION_OUTPUT_TARGETS.imageQueries.min,
    max: WORK_SIMULATION_OUTPUT_TARGETS.imageQueries.max,
    generator: (index) => `${taskName} image ${index + 1}`,
  });

  const referenceFactsFallback = buildDefaultReferenceFacts(
    taskName,
    params.role,
  );
  const focusPointsFallback = buildDefaultFocusPoints(taskName);
  const questionThemesFallback = buildDefaultQuestionThemes(taskName);

  return {
    reference,
    name: taskName,
    description: taskDescription,
    goal: taskGoal,
    retrieval: {
      pdfQueries,
      imageQueries,
    },
    descriptionPlan: {
      rolePurpose: fitText(
        params.rawTask?.descriptionPlan?.rolePurpose,
        `You guide ${taskName.toLowerCase()} so the work is accurate, clear, and complete.`,
        { min: 12, max: 220 },
      ),
      dayInLifeMoments: fillStringList({
        current: params.rawTask?.descriptionPlan?.dayInLifeMoments,
        fallbacks: [
          `Review the goal, tools, and current work for ${taskName.toLowerCase()}.`,
          `Work through the main step with accurate details and clear communication.`,
          `Confirm the result and hand off the next step to the right person.`,
        ],
        min: WORK_SIMULATION_OUTPUT_TARGETS.dayInLifeMoments.min,
        max: WORK_SIMULATION_OUTPUT_TARGETS.dayInLifeMoments.max,
        generator: (index) =>
          `Complete part ${index + 1} of ${taskName.toLowerCase()} in the right order.`,
      }),
      walkthroughSteps: fillStringList({
        current: params.rawTask?.descriptionPlan?.walkthroughSteps,
        fallbacks: [
          "Read the task goal and current context.",
          "Collect the information needed before acting.",
          "Choose the next step that fits the workflow.",
          "Confirm the result and share the next action clearly.",
        ],
        min: WORK_SIMULATION_OUTPUT_TARGETS.walkthroughSteps.min,
        max: WORK_SIMULATION_OUTPUT_TARGETS.walkthroughSteps.max,
        generator: (index) =>
          `Finish workflow step ${index + 1} for ${taskName.toLowerCase()}.`,
      }),
      exampleScenarioSeed: fitText(
        params.rawTask?.descriptionPlan?.exampleScenarioSeed,
        `A realistic ${params.role ?? "worker"} must complete ${taskName.toLowerCase()} during a normal shift while keeping the work clear and on time.`,
        { min: 12, max: 260 },
      ),
      focusPoints: fillStringList({
        current: params.rawTask?.descriptionPlan?.focusPoints,
        fallbacks: focusPointsFallback,
        min: WORK_SIMULATION_OUTPUT_TARGETS.focusPoints.min,
        max: WORK_SIMULATION_OUTPUT_TARGETS.focusPoints.max,
        generator: (index) => `${taskName} checkpoint ${index + 1}`,
      }),
      vocabulary: fillStringList({
        current: params.rawTask?.descriptionPlan?.vocabulary,
        fallbacks: buildDefaultVocabulary(params.role),
        min: WORK_SIMULATION_OUTPUT_TARGETS.vocabulary.min,
        max: WORK_SIMULATION_OUTPUT_TARGETS.vocabulary.max,
        generator: (index) => `${taskName} term ${index + 1}`,
      }),
      referenceFacts: fillStringList({
        current: params.rawTask?.descriptionPlan?.referenceFacts,
        fallbacks: referenceFactsFallback,
        min: WORK_SIMULATION_OUTPUT_TARGETS.referenceFacts.min,
        max: WORK_SIMULATION_OUTPUT_TARGETS.referenceFacts.max,
        generator: (index) =>
          `${taskName} uses a clear workflow fact ${index + 1} that can guide later scenes.`,
      }),
      questionThemes: fillStringList({
        current: params.rawTask?.descriptionPlan?.questionThemes,
        fallbacks: questionThemesFallback,
        min: WORK_SIMULATION_OUTPUT_TARGETS.questionThemes.min,
        max: WORK_SIMULATION_OUTPUT_TARGETS.questionThemes.max,
        generator: (index) => `${taskName} practice question ${index + 1}`,
      }),
    },
    choicePlan: {
      decisionFocus: fitText(
        params.rawTask?.choicePlan?.decisionFocus,
        `Choose the best next action for ${taskName.toLowerCase()} with clear reasoning.`,
        { min: 8, max: 220 },
      ),
      stageGoals: fillStringList({
        current: params.rawTask?.choicePlan?.stageGoals,
        fallbacks: focusPointsFallback,
        min: WORK_SIMULATION_OUTPUT_TARGETS.stageGoals.min,
        max: WORK_SIMULATION_OUTPUT_TARGETS.stageGoals.max,
        generator: (index) => `Decision checkpoint ${index + 1}`,
      }),
    },
    classifyPlan: {
      binThemes: fillStringList({
        current: params.rawTask?.classifyPlan?.binThemes,
        fallbacks: ["Best fit", "Needs review", "Off task"],
        min: WORK_SIMULATION_OUTPUT_TARGETS.binThemes.min,
        max: WORK_SIMULATION_OUTPUT_TARGETS.binThemes.max,
        generator: (index) => `Category ${index + 1}`,
      }),
      artifactFocus: fitText(
        params.rawTask?.classifyPlan?.artifactFocus,
        `Sort actions and artifacts for ${taskName.toLowerCase()} into the right categories.`,
        { min: 8, max: 220 },
      ),
    },
    interactionPlan: {
      personaRole: fitText(
        params.rawTask?.interactionPlan?.personaRole,
        params.role ?? "Team lead",
        { min: 3, max: 80 },
      ),
      scenario: fitText(
        params.rawTask?.interactionPlan?.scenario,
        `Talk through ${taskName.toLowerCase()} with a role-based partner and explain the best next step.`,
        { min: 12, max: 240 },
      ),
      objectives: fillStringList({
        current: params.rawTask?.interactionPlan?.objectives,
        fallbacks: questionThemesFallback,
        min: WORK_SIMULATION_OUTPUT_TARGETS.interactionObjectives.min,
        max: WORK_SIMULATION_OUTPUT_TARGETS.interactionObjectives.max,
        generator: (index) =>
          `Explain part ${index + 1} of ${taskName.toLowerCase()}`,
      }),
    },
  } satisfies PlannedTask;
}

export function normalizeWorkSimulationPlan(params: {
  raw: RawWorkSimulationPlan;
  taskCount: number;
  cluster: string | null;
  role: string | null;
  state?: SimulationGenerationState | null;
}) {
  const seenReferences = new Set<string>();
  const rawTasks = Array.isArray(params.raw.tasks) ? params.raw.tasks : [];
  const tasks: PlannedTask[] = [];

  for (let slot = 0; slot < params.taskCount; slot += 1) {
    tasks.push(
      normalizePlannedTask({
        rawTask: rawTasks[slot] ?? {},
        slot,
        taskCount: params.taskCount,
        cluster: params.cluster,
        role: params.role,
        state: params.state,
        seenReferences,
      }),
    );
  }

  const roleLabel = params.role ?? "work role";
  const clusterLabel = params.cluster ?? "career cluster";

  return workSimulationPlanSchema.parse({
    session: {
      name: fitText(
        params.raw.session?.name,
        `${roleLabel} workflow practice`,
        WORK_SIMULATION_OUTPUT_TARGETS.sessionName,
      ),
      description: fitText(
        params.raw.session?.description,
        `Practice realistic ${roleLabel.toLowerCase()} work across clear steps, decisions, and communication in ${clusterLabel.toLowerCase()}.`,
        WORK_SIMULATION_OUTPUT_TARGETS.sessionDescription,
      ),
      goal: fitText(
        params.raw.session?.goal,
        `Help the learner complete ${roleLabel.toLowerCase()} work with clear steps and correct decisions.`,
        WORK_SIMULATION_OUTPUT_TARGETS.sessionGoal,
      ),
    },
    tasks,
    completionSummary: fitText(
      params.raw.completionSummary,
      `The learner practices ${roleLabel.toLowerCase()} work from setup through completion with clear decisions and communication.`,
      WORK_SIMULATION_OUTPUT_TARGETS.completionSummary,
    ),
  });
}

function buildGlossaryEntries(
  task: PlannedTask,
  rawEntries: RawDescriptionSceneDraft["glossary"],
) {
  const items: Array<{ term: string; definition: string }> = [];
  const seen = new Set<string>();

  if (Array.isArray(rawEntries)) {
    for (const entry of rawEntries) {
      const term = cleanedString(entry?.term);
      const definition = cleanedString(entry?.definition);
      if (!term || !definition || seen.has(term)) {
        continue;
      }
      seen.add(term);
      items.push({ term, definition });
      if (items.length >= WORK_SIMULATION_OUTPUT_TARGETS.glossary.max) {
        return items;
      }
    }
  }

  for (const term of task.descriptionPlan.vocabulary) {
    if (seen.has(term)) {
      continue;
    }
    seen.add(term);
    items.push({
      term,
      definition: `${term} means a key concept used in this task.`,
    });
    if (items.length >= WORK_SIMULATION_OUTPUT_TARGETS.glossary.max) {
      return items;
    }
  }

  while (items.length < WORK_SIMULATION_OUTPUT_TARGETS.glossary.min) {
    const index = items.length + 1;
    const term = `task term ${index}`;
    if (seen.has(term)) {
      break;
    }
    seen.add(term);
    items.push({
      term,
      definition: `Task term ${index} is a useful idea for ${task.name.toLowerCase()}.`,
    });
  }

  return items.slice(0, WORK_SIMULATION_OUTPUT_TARGETS.glossary.max);
}

function buildQuestionBankEntries(
  task: PlannedTask,
  rawEntries: RawDescriptionSceneDraft["questionBank"],
) {
  const items: Array<{ question: string; purpose: string }> = [];

  if (Array.isArray(rawEntries)) {
    for (const entry of rawEntries) {
      const question = cleanedString(entry?.question);
      const purpose = cleanedString(entry?.purpose);
      if (!question || !purpose) {
        continue;
      }
      items.push({ question, purpose });
      if (items.length >= WORK_SIMULATION_OUTPUT_TARGETS.questionBank.max) {
        return items;
      }
    }
  }

  for (const [index, theme] of task.descriptionPlan.questionThemes.entries()) {
    items.push({
      question: `How would you handle ${theme.toLowerCase()}?`,
      purpose: `Check understanding for question theme ${index + 1}.`,
    });
    if (items.length >= WORK_SIMULATION_OUTPUT_TARGETS.questionBank.max) {
      return items;
    }
  }

  while (items.length < WORK_SIMULATION_OUTPUT_TARGETS.questionBank.min) {
    const index = items.length + 1;
    items.push({
      question: `What is the best next step for checkpoint ${index}?`,
      purpose: `Fill fallback practice question ${index}.`,
    });
  }

  return items.slice(0, WORK_SIMULATION_OUTPUT_TARGETS.questionBank.max);
}

function buildFallbackMarkdown(task: PlannedTask) {
  const glossary = task.descriptionPlan.vocabulary
    .slice(0, 4)
    .map((term) => `- **${term}:** ${term} is a key idea used in this task.`)
    .join("\n");

  const practiceChecks = task.descriptionPlan.questionThemes
    .slice(0, 4)
    .map((theme) => `- How would you handle ${theme.toLowerCase()}?`)
    .join("\n");

  return [
    `## ${task.name}`,
    "",
    task.descriptionPlan.rolePurpose,
    "",
    "## Day In The Work",
    ...task.descriptionPlan.dayInLifeMoments.map((moment) => `- ${moment}`),
    "",
    "## Example Scenario",
    task.descriptionPlan.exampleScenarioSeed,
    "",
    "## Step By Step",
    ...task.descriptionPlan.walkthroughSteps.map(
      (step, index) => `${index + 1}. ${step}`,
    ),
    "",
    "## Key Terms",
    glossary,
    "",
    "## Practice Checks",
    practiceChecks,
  ].join("\n");
}

export function normalizeDescriptionSceneDraft(params: {
  raw: RawDescriptionSceneDraft;
  task: PlannedTask;
}) {
  return descriptionSceneDraftSchema.parse({
    title: fitText(params.raw.title, `${params.task.name} overview`, {
      min: 3,
      max: 120,
    }),
    description: fitText(params.raw.description, params.task.description, {
      min: 8,
      max: 220,
    }),
    markdown: fitMarkdown(
      params.raw.markdown,
      buildFallbackMarkdown(params.task),
      { min: 80, max: 20_000 },
    ),
    anchors: fillStringList({
      current: params.raw.anchors,
      fallbacks: [
        ...params.task.descriptionPlan.focusPoints,
        ...params.task.descriptionPlan.vocabulary,
      ],
      min: WORK_SIMULATION_OUTPUT_TARGETS.anchors.min,
      max: WORK_SIMULATION_OUTPUT_TARGETS.anchors.max,
      generator: (index) => `${params.task.reference} anchor ${index + 1}`,
    }),
    imageQueriesUsed: fillStringList({
      current: params.raw.imageQueriesUsed,
      fallbacks: params.task.retrieval.imageQueries,
      min: WORK_SIMULATION_OUTPUT_TARGETS.imageQueriesUsed.min,
      max: WORK_SIMULATION_OUTPUT_TARGETS.imageQueriesUsed.max,
      generator: (index) => `${params.task.name} image ${index + 1}`,
    }),
    referenceFacts: fillStringList({
      current: params.raw.referenceFacts,
      fallbacks: params.task.descriptionPlan.referenceFacts,
      min: WORK_SIMULATION_OUTPUT_TARGETS.descriptionReferenceFacts.min,
      max: WORK_SIMULATION_OUTPUT_TARGETS.descriptionReferenceFacts.max,
      generator: (index) =>
        `${params.task.name} uses a clear fact ${index + 1}.`,
    }),
    glossary: buildGlossaryEntries(params.task, params.raw.glossary),
    questionBank: buildQuestionBankEntries(
      params.task,
      params.raw.questionBank,
    ),
  });
}

function normalizeChoiceOptions(params: {
  rawOptions: unknown;
  stageId: string;
  imageQueries: string[];
}) {
  const rawOptions = Array.isArray(params.rawOptions) ? params.rawOptions : [];
  const options: Array<{ id: string; label: string; image: string | null }> =
    [];

  rawOptions.forEach((option, index) => {
    const label = cleanedString((option as { label?: unknown })?.label);
    if (!label) {
      return;
    }

    options.push({
      id:
        cleanedString((option as { id?: unknown })?.id) ??
        `${params.stageId}-option-${index + 1}`,
      label,
      image:
        cleanedString((option as { image?: unknown })?.image) ??
        params.imageQueries[index % Math.max(1, params.imageQueries.length)] ??
        null,
    });
  });

  const defaultLabels = [
    "Choose the step that follows the established workflow.",
    "Skip the check and move forward too quickly.",
    "Use unclear wording and guess the next action.",
    "Switch to an unrelated task before finishing this one.",
    "Confirm the wrong detail and hand it off early.",
  ];

  let index = 0;
  while (options.length < WORK_SIMULATION_OUTPUT_TARGETS.choiceOptions.min) {
    options.push({
      id: `${params.stageId}-option-${options.length + 1}`,
      label: defaultLabels[index] ?? `Option ${options.length + 1}`,
      image:
        params.imageQueries[
          options.length % Math.max(1, params.imageQueries.length)
        ] ?? null,
    });
    index += 1;
  }

  return options.slice(0, WORK_SIMULATION_OUTPUT_TARGETS.choiceOptions.max);
}

export function normalizeChoiceSceneDraft(params: {
  raw: RawChoiceSceneDraft;
  task: PlannedTask;
  description: DescriptionSceneDraft;
}) {
  const rawStages = Array.isArray(params.raw.content?.stages)
    ? params.raw.content.stages
    : [];
  const stageSeeds = fillStringList({
    current: params.task.choicePlan.stageGoals,
    fallbacks: params.task.descriptionPlan.focusPoints,
    min: WORK_SIMULATION_OUTPUT_TARGETS.choiceStages.min,
    max: WORK_SIMULATION_OUTPUT_TARGETS.choiceStages.max,
    generator: (index) => `Decision point ${index + 1}`,
  });

  const stages = Array.from({
    length: Math.max(
      WORK_SIMULATION_OUTPUT_TARGETS.choiceStages.min,
      Math.min(
        WORK_SIMULATION_OUTPUT_TARGETS.choiceStages.max,
        rawStages.length || stageSeeds.length,
      ),
    ),
  }).map((_, index) => {
    const rawStage = rawStages[index];
    const seed = stageSeeds[index] ?? `Decision point ${index + 1}`;
    const stageId =
      cleanedString(rawStage?.id) ??
      `${params.task.reference}-stage-${index + 1}`;
    const options = normalizeChoiceOptions({
      rawOptions: rawStage?.options,
      stageId,
      imageQueries: params.task.retrieval.imageQueries,
    });

    const rawCorrectIds = cleanedStringArray(rawStage?.correctOptionIds);
    const correctOptionId =
      rawCorrectIds.find((id) => options.some((option) => option.id === id)) ??
      options[0]?.id ??
      `${stageId}-option-1`;

    return {
      id: stageId,
      question: fitText(
        rawStage?.question,
        `Which action best supports ${seed.toLowerCase()}?`,
        { min: 8, max: 220 },
      ),
      options,
      allowUnsure:
        typeof rawStage?.allowUnsure === "boolean"
          ? rawStage.allowUnsure
          : false,
      mode: rawStage?.mode === "multi" ? "multi" : "single",
      correctOptionIds: [correctOptionId],
      initialSelectedOptionIds: cleanedStringArray(
        rawStage?.initialSelectedOptionIds,
      ).filter((id) => options.some((option) => option.id === id)),
    };
  });

  return choiceSceneDraftSchema.parse({
    title: fitText(params.raw.title, `${params.task.name} decision check`, {
      min: 3,
      max: 120,
    }),
    description: fitText(
      params.raw.description,
      params.task.choicePlan.decisionFocus,
      { min: 8, max: 220 },
    ),
    content: {
      helpTip:
        cleanedString(params.raw.content?.helpTip) ??
        `Use the description scene facts and pick the option that best fits the workflow.`,
      stages,
    },
  });
}

export function normalizeClassifySceneDraft(params: {
  raw: RawClassifySceneDraft;
  task: PlannedTask;
  description: DescriptionSceneDraft;
}) {
  const rawBins = Array.isArray(params.raw.content?.bins)
    ? params.raw.content.bins
    : [];
  const binNames = fillStringList({
    current: rawBins.map((bin) => cleanedString(bin?.name)).filter(Boolean),
    fallbacks: params.task.classifyPlan.binThemes,
    min: WORK_SIMULATION_OUTPUT_TARGETS.classifyBins.min,
    max: WORK_SIMULATION_OUTPUT_TARGETS.classifyBins.max,
    generator: (index) => `Category ${index + 1}`,
  });

  const bins = binNames.map((name, index) => {
    const rawBin = rawBins[index];
    return {
      id:
        cleanedString(rawBin?.id) ??
        `${params.task.reference}-bin-${index + 1}`,
      name,
      description:
        cleanedString(rawBin?.description) ??
        `Use this bin for items that best match ${name.toLowerCase()}.`,
      color: cleanedString(rawBin?.color) ?? null,
      bgColor: cleanedString(rawBin?.bgColor) ?? null,
      borderColor: cleanedString(rawBin?.borderColor) ?? null,
    };
  });

  const rawItems = Array.isArray(params.raw.content?.items)
    ? params.raw.content.items
    : [];
  const itemNames = fillStringList({
    current: rawItems.map((item) => cleanedString(item?.name)).filter(Boolean),
    fallbacks: [
      ...params.task.descriptionPlan.focusPoints,
      ...params.task.descriptionPlan.referenceFacts.map(
        (fact, index) => `Fact item ${index + 1}`,
      ),
    ],
    min: WORK_SIMULATION_OUTPUT_TARGETS.classifyItems.min,
    max: WORK_SIMULATION_OUTPUT_TARGETS.classifyItems.max,
    generator: (index) => `${params.task.name} item ${index + 1}`,
  });

  const items = itemNames.map((name, index) => {
    const rawItem = rawItems[index];
    const fallbackBinId = bins[index % bins.length]?.id ?? null;
    const rawBinId = cleanedString(rawItem?.binId);
    const resolvedBinId =
      rawBinId && bins.some((bin) => bin.id === rawBinId)
        ? rawBinId
        : fallbackBinId;

    return {
      id:
        cleanedString(rawItem?.id) ??
        `${params.task.reference}-item-${index + 1}`,
      name,
      image:
        cleanedString(rawItem?.image) ??
        params.task.retrieval.imageQueries[
          index % Math.max(1, params.task.retrieval.imageQueries.length)
        ] ??
        null,
      imageQuery:
        cleanedString(rawItem?.imageQuery) ??
        params.task.retrieval.imageQueries[
          index % Math.max(1, params.task.retrieval.imageQueries.length)
        ] ??
        null,
      binId: resolvedBinId ?? bins[0]?.id ?? `${params.task.reference}-bin-1`,
    };
  });

  return classifySceneDraftSchema.parse({
    title: fitText(params.raw.title, `${params.task.name} sorting practice`, {
      min: 3,
      max: 120,
    }),
    description: fitText(
      params.raw.description,
      params.task.classifyPlan.artifactFocus,
      { min: 8, max: 220 },
    ),
    content: {
      helpTip:
        cleanedString(params.raw.content?.helpTip) ??
        `Sort each item into the bin that best matches the description scene facts.`,
      labels: {
        itemsHeading:
          cleanedString(params.raw.content?.labels?.itemsHeading) ??
          "Items to sort",
        submitTitle:
          cleanedString(params.raw.content?.labels?.submitTitle) ??
          "Check answers",
        emptyStateMessage:
          cleanedString(params.raw.content?.labels?.emptyStateMessage) ??
          "Move every item into a bin before you submit.",
      },
      bins,
      items,
      autoPopulateImages:
        typeof params.raw.content?.autoPopulateImages === "boolean"
          ? params.raw.content.autoPopulateImages
          : true,
    },
  });
}

export function normalizeInteractionSceneDraft(params: {
  raw: RawInteractionSceneDraft;
  task: PlannedTask;
}) {
  const rawContent = interactionContentInputSchema.parse(
    params.raw.content ?? {},
  );
  const normalizedContent = normalizeInteractionContent(
    rawContent,
    getDefaultInteractionLimits(),
  );

  return interactionSceneDraftSchema.parse({
    title: fitText(
      params.raw.title,
      `${params.task.name} conversation practice`,
      { min: 3, max: 120 },
    ),
    description: fitText(
      params.raw.description,
      params.task.interactionPlan.scenario,
      { min: 8, max: 220 },
    ),
    content: normalizedContent,
  });
}
