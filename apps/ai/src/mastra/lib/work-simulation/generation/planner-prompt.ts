import {
  WORK_SIMULATION_STYLE_GUIDE,
  buildPdfContextQuery,
  formatPdfContextForPrompt,
} from "./prompt-rules";
import { WORK_SIMULATION_OUTPUT_TARGETS } from "./output-normalization";
import type { PdfContextMatch } from "../search/search-pdf-context";
import type { SimulationGenerationState } from "../types/session";

export function buildPlannerPrompt(input: {
  cluster: string | null;
  role: string | null;
  taskCount: number;
  state: SimulationGenerationState;
  pdfContext: PdfContextMatch[];
}) {
  const stateSummary = {
    session: input.state.session,
    tasks: input.state.tasks.map((task) => ({
      id: task.id,
      name: task.name,
      description: task.description,
      goal: task.goal,
      sceneTypes: task.scenes.map((scene) => scene.type),
    })),
  };

  return [
    WORK_SIMULATION_STYLE_GUIDE,
    "",
    "You are the planning agent for a work simulation workflow.",
    "Plan the session metadata and the exact set of task slots that the workflow will execute.",
    "",
    "## Task narrative arc",
    "Each task MUST follow the Read → Recall → Organise → Apply pattern:",
    "1. Description teaches the facts (the textbook chapter).",
    "2. Choice tests basic recall of those facts (the pop quiz).",
    "3. Classify tests organisational understanding — which things go where (the sorting exercise).",
    "4. Interaction tests applied use in a realistic conversation (the practice call).",
    "",
    "The choice `decisionFocus` must directly reference a key fact from `descriptionPlan.referenceFacts`.",
    "The classify `binThemes` must map to natural, non-overlapping categories visible in the description content.",
    "The interaction `objectives` must ask the learner to USE the same vocabulary and facts in spoken conversation.",
    "Design for easy 90%+ scores: description teaches everything; other scenes only test what was taught.",
    "",
    "## Session metadata",
    "Session metadata must produce a clear card-friendly overview.",
    `Session name must be concise (${WORK_SIMULATION_OUTPUT_TARGETS.sessionName.min}-${WORK_SIMULATION_OUTPUT_TARGETS.sessionName.max} chars), specific, and easy to scan.`,
    `Session description must summarise what will be practised (${WORK_SIMULATION_OUTPUT_TARGETS.sessionDescription.min}-${WORK_SIMULATION_OUTPUT_TARGETS.sessionDescription.max} chars).`,
    "Avoid generic names like 'Work Simulation' unless no better context exists.",
    "",
    "## Task slot rules",
    `Return exactly ${input.taskCount} tasks total.`,
    `The workflow already owns the task count and will always create exactly ${input.taskCount} tasks.`,
    `The first ${input.state.tasks.length} task slots already exist in the session and must stay in the same slot order.`,
    "When an existing slot already has scenes, keep the task concept aligned with that slot instead of replacing it with a new concept.",
    "Fill every task slot with complete task metadata and downstream scene guidance.",
    "For each task, provide scene guidance for description, choice, classify, and interaction generation.",
    "",
    "## Field-level constraints",
    "Description planning must define rolePurpose, dayInLifeMoments, walkthroughSteps, exampleScenarioSeed, focusPoints, vocabulary, referenceFacts, and questionThemes.",
    `For every task, keep pdfQueries between ${WORK_SIMULATION_OUTPUT_TARGETS.pdfQueries.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.pdfQueries.max}.`,
    `For every task, keep imageQueries between ${WORK_SIMULATION_OUTPUT_TARGETS.imageQueries.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.imageQueries.max}.`,
    `For every task, keep dayInLifeMoments between ${WORK_SIMULATION_OUTPUT_TARGETS.dayInLifeMoments.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.dayInLifeMoments.max}.`,
    `For every task, keep walkthroughSteps between ${WORK_SIMULATION_OUTPUT_TARGETS.walkthroughSteps.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.walkthroughSteps.max}.`,
    `For every task, keep focusPoints between ${WORK_SIMULATION_OUTPUT_TARGETS.focusPoints.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.focusPoints.max}.`,
    `For every task, keep vocabulary between ${WORK_SIMULATION_OUTPUT_TARGETS.vocabulary.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.vocabulary.max}.`,
    `For every task, keep referenceFacts between ${WORK_SIMULATION_OUTPUT_TARGETS.referenceFacts.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.referenceFacts.max}.`,
    "  Each referenceFact must be a single testable sentence (e.g., 'The cooler must stay between 2°C and 4°C').",
    `For every task, keep questionThemes between ${WORK_SIMULATION_OUTPUT_TARGETS.questionThemes.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.questionThemes.max}.`,
    `For every task, keep choice stageGoals between ${WORK_SIMULATION_OUTPUT_TARGETS.stageGoals.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.stageGoals.max}.`,
    `For every task, keep classify binThemes between ${WORK_SIMULATION_OUTPUT_TARGETS.binThemes.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.binThemes.max}.`,
    "  Classify binThemes must be categorically distinct — never overlapping.",
    `For every task, keep interaction objectives between ${WORK_SIMULATION_OUTPUT_TARGETS.interactionObjectives.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.interactionObjectives.max}.`,
    "  Each interaction objective must be a completion-based recall of a specific description fact.",
    `Completion summary must stay between ${WORK_SIMULATION_OUTPUT_TARGETS.completionSummary.min} and ${WORK_SIMULATION_OUTPUT_TARGETS.completionSummary.max} characters.`,
    "",
    "## Quality checks",
    "Before finalizing, count every array in your JSON and verify it respects the required minimum and maximum.",
    "Plan every task around realistic duties, decisions, communication, and workflow steps.",
    "Do not use sensory framing (feel/touch/hear/smell) in planning language.",
    "Call describe_role_context when cluster or role needs richer grounding.",
    "Call search_pdf_context only when you need conduct, policy, or tutorial support.",
    "Keep retrieval queries short and practical.",
    "",
    `Cluster: ${input.cluster ?? "unspecified"}`,
    `Role: ${input.role ?? "unspecified"}`,
    "",
    "Current state snapshot:",
    JSON.stringify(stateSummary, null, 2),
    "",
    "Suggested PDF prefetch query:",
    buildPdfContextQuery(input.state, input.cluster, input.role) || "None",
    "",
    "Prefetched PDF excerpts:",
    formatPdfContextForPrompt(input.pdfContext),
    "",
    "Return structured JSON only.",
  ].join("\n");
}
