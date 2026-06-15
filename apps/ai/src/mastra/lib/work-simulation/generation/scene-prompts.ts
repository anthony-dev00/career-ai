import {
  CHOICE_SCENE_RULES,
  CLASSIFY_SCENE_RULES,
  DESCRIPTION_SCENE_RULES,
  INTERACTION_SCENE_RULES,
  MARKDOC_FORMAT_REFERENCE,
  WORK_SIMULATION_STYLE_GUIDE,
  formatPdfContextForPrompt,
} from "./prompt-rules";
import { WORK_SIMULATION_OUTPUT_TARGETS } from "./output-normalization";
import type { PdfContextMatch } from "../search/search-pdf-context";
import type { PlannedTask } from "./agent-schemas";

type DescriptionReferencePack = {
  title: string;
  description: string;
  markdown: string;
  anchors: string[];
  referenceFacts: string[];
  glossary: Array<{ term: string; definition: string }>;
  questionBank: Array<{ question: string; purpose: string }>;
};

function buildTaskHeader(params: {
  cluster: string | null;
  role: string | null;
  session: {
    name: string;
    description: string;
    goal: string;
  };
  task: PlannedTask;
}) {
  return [
    `Cluster: ${params.cluster ?? "unspecified"}`,
    `Role: ${params.role ?? "unspecified"}`,
    `Session name: ${params.session.name}`,
    `Session description: ${params.session.description}`,
    `Session goal: ${params.session.goal}`,
    `Task reference: ${params.task.reference}`,
    `Task name: ${params.task.name}`,
    `Task description: ${params.task.description}`,
    `Task goal: ${params.task.goal}`,
  ].join("\n");
}

function joinOrNone(values: string[]) {
  if (!values.length) {
    return "None";
  }
  return values.join("; ");
}

function formatDescriptionReferencePack(reference: DescriptionReferencePack) {
  const glossaryLines = reference.glossary.length
    ? reference.glossary
        .map(
          (entry, index) => `${index + 1}. ${entry.term}: ${entry.definition}`,
        )
        .join("\n")
    : "None";

  const questionLines = reference.questionBank.length
    ? reference.questionBank
        .map(
          (entry, index) =>
            `${index + 1}. ${entry.question} (Purpose: ${entry.purpose})`,
        )
        .join("\n")
    : "None";

  return [
    `Reusable anchors: ${joinOrNone(reference.anchors)}`,
    `Reference facts: ${joinOrNone(reference.referenceFacts)}`,
    "Glossary:",
    glossaryLines,
    "Question bank:",
    questionLines,
  ].join("\n");
}

export function buildDescriptionPrompt(params: {
  cluster: string | null;
  role: string | null;
  session: {
    name: string;
    description: string;
    goal: string;
  };
  task: PlannedTask;
  pdfContext: PdfContextMatch[];
}) {
  return [
    WORK_SIMULATION_STYLE_GUIDE,
    "",
    MARKDOC_FORMAT_REFERENCE,
    "",
    DESCRIPTION_SCENE_RULES,
    "",
    "---",
    "",
    "You are the description scene agent.",
    "Write a self-contained textbook chapter for this task.",
    "Every downstream scene (choice quiz, classify sorting, interaction conversation) draws ONLY from what you write here.",
    "If you don't teach it, the learner can't answer it.",
    "",
    "IMPORTANT WORKFLOW:",
    "1. Call search_scene_images FIRST to get real image URLs for the scene.",
    "2. Use search_pdf_context only when it strengthens workflow guidance or conduct details.",
    "3. After composing your Markdoc, call validate_markdoc to verify it parses cleanly.",
    "4. If validate_markdoc returns errors, fix them before finalizing.",
    "",
    "CRITICAL OUTPUT FORMATTING:",
    "- Your `markdown` field must contain well-formatted Markdoc with PROPER LINE BREAKS.",
    "- Use \\n\\n (double newline) between every block: headings, paragraphs, lists, tags, tables.",
    "- NEVER output the entire markdown as a single continuous line.",
    "- When writing JSON, the `markdown` string must preserve real newlines (use \\n characters).",
    "- Each heading must start on its own line: \\n\\n## Heading\\n\\n",
    "- Each custom tag must start on its own line: \\n\\n{% tag %}\\n...\\n{% /tag %}\\n\\n",
    "- Lists must have a blank line before and after the list block.",
    "- Tables must have a blank line before and after.",
    "",
    buildTaskHeader(params),
    "",
    `Role purpose: ${params.task.descriptionPlan.rolePurpose}`,
    `Day-in-life moments: ${joinOrNone(params.task.descriptionPlan.dayInLifeMoments)}`,
    `Walkthrough steps: ${joinOrNone(params.task.descriptionPlan.walkthroughSteps)}`,
    `Example scenario seed: ${params.task.descriptionPlan.exampleScenarioSeed}`,
    `Description focus points: ${params.task.descriptionPlan.focusPoints.join("; ")}`,
    `Vocabulary to define: ${params.task.descriptionPlan.vocabulary.join("; ")}`,
    `Reference facts to ground later scenes: ${joinOrNone(params.task.descriptionPlan.referenceFacts)}`,
    `Question themes for downstream practice: ${joinOrNone(params.task.descriptionPlan.questionThemes)}`,
    `Suggested image themes: ${params.task.retrieval.imageQueries.join("; ")}`,
    `Suggested PDF queries: ${params.task.retrieval.pdfQueries.join("; ") || "None"}`,
    "",
    "Prefetched PDF excerpts:",
    formatPdfContextForPrompt(params.pdfContext),
    "",
    "Structured output must include:",
    `- "anchors": key reusable terms/facts (${WORK_SIMULATION_OUTPUT_TARGETS.anchors.min}-${WORK_SIMULATION_OUTPUT_TARGETS.anchors.max}).`,
    `- "imageQueriesUsed": concrete image queries (${WORK_SIMULATION_OUTPUT_TARGETS.imageQueriesUsed.min}-${WORK_SIMULATION_OUTPUT_TARGETS.imageQueriesUsed.max}).`,
    `- "referenceFacts": single testable sentences the quiz/sort/conversation scenes will use (${WORK_SIMULATION_OUTPUT_TARGETS.descriptionReferenceFacts.min}-${WORK_SIMULATION_OUTPUT_TARGETS.descriptionReferenceFacts.max}).`,
    `- "glossary": term/definition pairs (${WORK_SIMULATION_OUTPUT_TARGETS.glossary.min}-${WORK_SIMULATION_OUTPUT_TARGETS.glossary.max}).`,
    `- "questionBank": question/purpose pairs — each requiring recall of ONE specific fact (${WORK_SIMULATION_OUTPUT_TARGETS.questionBank.min}-${WORK_SIMULATION_OUTPUT_TARGETS.questionBank.max}).`,
    "",
    "Write thoroughly. The learner should finish reading this and feel ready to try the task.",
    "Use specific names, times, numbers, and details. Teach the job directly.",
    "Use tags that naturally fit the content — you do NOT need to use every available tag.",
    "",
    "Return structured JSON only.",
  ].join("\n");
}

export function buildChoicePrompt(params: {
  cluster: string | null;
  role: string | null;
  session: {
    name: string;
    description: string;
    goal: string;
  };
  task: PlannedTask;
  description: DescriptionReferencePack;
}) {
  return [
    WORK_SIMULATION_STYLE_GUIDE,
    "",
    CHOICE_SCENE_RULES,
    "",
    "You are the choice scene agent.",
    "Design a simple recall quiz. The learner can see the description in a side panel while answering.",
    "A learner who read the description once should score 90%+.",
    "",
    "Use the questionBank below as the primary source for stage questions.",
    "Use only the facts established in the description scene.",
    "Call search_scene_images before finalizing the response.",
    "",
    buildTaskHeader(params),
    "",
    `Decision focus: ${params.task.choicePlan.decisionFocus}`,
    `Stage goals: ${params.task.choicePlan.stageGoals.join("; ")}`,
    "",
    formatDescriptionReferencePack(params.description),
    "",
    "Description scene title:",
    params.description.title,
    "",
    "Description scene summary:",
    params.description.description,
    "",
    "Description scene markdown:",
    params.description.markdown,
    "",
    "## Difficulty rules",
    "- The correct answer must be DIRECTLY STATED in the description markdown above.",
    "- Distractors must be obviously wrong to someone who read the description:",
    "  1 'close but opposite', 1 'different role/context', 1-2 'plausible but fabricated'.",
    "- Each question tests recall of ONE specific reference fact. No inference or combining required.",
    "- Frame each question as: 'Based on what you just read, which is correct?'",
    "",
    `Return ${WORK_SIMULATION_OUTPUT_TARGETS.choiceStages.min}-${WORK_SIMULATION_OUTPUT_TARGETS.choiceStages.max} stages.`,
    `Each stage must contain ${WORK_SIMULATION_OUTPUT_TARGETS.choiceOptions.min}-${WORK_SIMULATION_OUTPUT_TARGETS.choiceOptions.max} options.`,
    "Each stage must declare exactly one correct option id.",
    "Before finalizing, count stages and options and make sure every stage is complete.",
    "",
    "Return structured JSON only.",
  ].join("\n");
}

export function buildClassifyPrompt(params: {
  cluster: string | null;
  role: string | null;
  session: {
    name: string;
    description: string;
    goal: string;
  };
  task: PlannedTask;
  description: DescriptionReferencePack;
}) {
  return [
    WORK_SIMULATION_STYLE_GUIDE,
    "",
    CLASSIFY_SCENE_RULES,
    "",
    "You are the classify scene agent.",
    "Design a simple sorting exercise. The learner can see the description in a side panel while sorting.",
    "A learner who read the description once should score 90%+.",
    "",
    "Use the glossary and referenceFacts below as the primary source for items.",
    "Use only the artifacts established in the description scene.",
    "Call search_scene_images before finalizing the response.",
    "",
    buildTaskHeader(params),
    "",
    `Bin themes: ${params.task.classifyPlan.binThemes.join("; ")}`,
    `Artifact focus: ${params.task.classifyPlan.artifactFocus}`,
    "",
    formatDescriptionReferencePack(params.description),
    "",
    "Description scene summary:",
    params.description.description,
    "",
    "Description scene markdown:",
    params.description.markdown,
    "",
    "## Difficulty rules",
    "- Bins must be CATEGORICALLY DISTINCT — no overlap. Include a 1-sentence description for each bin.",
    "- Items must be EXACT terms, tools, or objects from the description — not paraphrased.",
    "- Every item must clearly belong to exactly one bin based on the description content.",
    "- No trick items. Sorting should be straightforward for anyone who read the description.",
    "",
    `Return ${WORK_SIMULATION_OUTPUT_TARGETS.classifyBins.min}-${WORK_SIMULATION_OUTPUT_TARGETS.classifyBins.max} bins.`,
    `Return ${WORK_SIMULATION_OUTPUT_TARGETS.classifyItems.min}-${WORK_SIMULATION_OUTPUT_TARGETS.classifyItems.max} items.`,
    "Every item must point to a valid bin id from the bins array.",
    "Before finalizing, count bins, count items, and confirm every item binId exists.",
    "",
    "Return structured JSON only.",
  ].join("\n");
}

export function buildInteractionPrompt(params: {
  cluster: string | null;
  role: string | null;
  session: {
    name: string;
    description: string;
    goal: string;
  };
  task: PlannedTask;
  description: DescriptionReferencePack;
  pdfContext: PdfContextMatch[];
}) {
  return [
    WORK_SIMULATION_STYLE_GUIDE,
    "",
    INTERACTION_SCENE_RULES,
    "",
    "You are the interaction scene agent.",
    "Design a short, friendly role-play conversation. The learner can see the description in a side panel during the chat.",
    "A learner who read the description once should score 90%+.",
    "",
    "Call list_voices before finalizing the scene so persona.voice is populated.",
    "Use search_pdf_context only when conduct or workflow guidance is missing.",
    "",
    buildTaskHeader(params),
    "",
    `Persona role: ${params.task.interactionPlan.personaRole}`,
    `Scenario: ${params.task.interactionPlan.scenario}`,
    `Objectives: ${params.task.interactionPlan.objectives.join("; ")}`,
    "",
    formatDescriptionReferencePack(params.description),
    "",
    "Description scene summary:",
    params.description.description,
    "",
    "Description scene markdown:",
    params.description.markdown,
    "",
    "Prefetched PDF excerpts:",
    formatPdfContextForPrompt(params.pdfContext),
    "",
    "## Persona design",
    "- Friendly, patient, supportive colleague or supervisor — never adversarial.",
    "- Speaks at grade 5-6 reading level. Short sentences.",
    "- Guides the learner toward the answer with gentle prompts if they are stuck.",
    "- Never demands outside knowledge. Every correct answer is findable in the description.",
    "",
    "## Objective design",
    "- Objectives must be COMPLETION-BASED, not performance-based.",
    "  Good: 'Mention the three PPE items listed in the safety section.'",
    "  Bad:  'Demonstrate professional communication skills.'",
    "- Each objective should be achievable in 2-3 conversational turns.",
    "- The persona should naturally steer toward the next objective after one is met.",
    "",
    `Return ${WORK_SIMULATION_OUTPUT_TARGETS.interactionObjectives.min}-${WORK_SIMULATION_OUTPUT_TARGETS.interactionObjectives.max} learner-facing objectives.`,
    "Provide a complete persona, briefing, objectives, rubric, and limits object.",
    "Before finalizing, count objectives and confirm persona.voice is present.",
    "",
    "Return structured JSON only.",
  ].join("\n");
}
