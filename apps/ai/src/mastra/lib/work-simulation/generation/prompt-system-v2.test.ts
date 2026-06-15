import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import {
  createWorkSimulationPlanSchema,
  descriptionSceneDraftSchema,
} from "./agent-schemas";
import {
  WORK_SIMULATION_OUTPUT_TARGETS,
  normalizeWorkSimulationPlan,
} from "./output-normalization";
import { validateMarkdown } from "./markdoc";
import {
  buildChoicePrompt,
  buildDescriptionPrompt,
  buildInteractionPrompt,
} from "./scene-prompts";
import { WORK_SIMULATION_STYLE_GUIDE } from "./prompt-rules";
import { queueSceneQualityEvaluation } from "../evals";

test("style guide includes hard negative rule coverage", () => {
  assert.match(WORK_SIMULATION_STYLE_GUIDE, /Explain -> Example -> Ask/);
  assert.match(
    WORK_SIMULATION_STYLE_GUIDE,
    /Do not mention platform limits, sensory limits, or missing tools/,
  );
  assert.match(
    WORK_SIMULATION_STYLE_GUIDE,
    /Do not write lines like "you cannot feel\/touch\/hear"/,
  );
});

test("planner schema requires new description planning fields", () => {
  const schema = createWorkSimulationPlanSchema(1);
  const parsed = schema.parse({
    session: {
      name: "Medical Intake Basics",
      description: "Practice first-shift patient intake and handoff workflow.",
      goal: "Complete a clean intake handoff.",
    },
    tasks: [
      {
        reference: "intake-shift-start",
        name: "Start-of-Shift Intake",
        description: "Handle first patient intake and route details to the team.",
        goal: "Collect, verify, and route intake details clearly.",
        retrieval: {
          pdfQueries: ["What intake policies apply at shift start?"],
          imageQueries: ["medical intake desk", "clinic check in", "triage form"],
        },
        descriptionPlan: {
          rolePurpose: "You collect key information and keep the intake flow safe.",
          dayInLifeMoments: [
            "Open intake board at shift start.",
            "Greet and verify patient information.",
            "Escalate urgent flags to the nurse lead.",
          ],
          walkthroughSteps: [
            "Read the shift note.",
            "Verify identity and contact details.",
            "Capture symptoms using plain words.",
            "Confirm handoff destination.",
          ],
          exampleScenarioSeed:
            "A new patient arrives with urgent symptoms during a busy intake period.",
          focusPoints: [
            "Patient verification",
            "Urgency checks",
            "Clear handoff notes",
            "Team communication",
          ],
          vocabulary: ["triage", "handoff", "intake form", "red flag"],
          referenceFacts: [
            "Identity must be confirmed before intake proceeds.",
            "Urgent symptoms are escalated immediately.",
            "Notes must be concise and complete.",
            "Handoff destination must be confirmed.",
            "Each intake action is time-stamped.",
            "The learner should ask one clear question at a time.",
          ],
          questionThemes: [
            "Urgent symptom escalation",
            "Accurate note writing",
            "Clear handoff language",
          ],
        },
        choicePlan: {
          decisionFocus: "Choose the safest next intake action.",
          stageGoals: ["Assess urgency", "Choose handoff owner"],
        },
        classifyPlan: {
          binThemes: ["Urgent now", "Routine intake"],
          artifactFocus: "Intake notes and escalation triggers",
        },
        interactionPlan: {
          personaRole: "Charge Nurse",
          scenario: "The nurse asks for a clear intake update and next action.",
          objectives: [
            "Summarize intake details clearly.",
            "Explain urgency and handoff choice.",
          ],
        },
      },
    ],
    completionSummary: "Learner practiced intake flow from greeting to handoff.",
  });

  assert.equal(parsed.tasks[0]?.descriptionPlan.rolePurpose.length > 0, true);
  assert.equal(parsed.tasks[0]?.descriptionPlan.referenceFacts.length >= 6, true);
});

test("planner normalization repairs underfilled grounding metadata", () => {
  const normalized = normalizeWorkSimulationPlan({
    raw: {
      session: {
        name: "Support Desk Basics",
        description: "Practice greeting, triage, and handoff workflow.",
        goal: "Handle first ticket handoff clearly.",
      },
      tasks: [
        {
          reference: "support-open",
          name: "Open Desk",
          description: "Handle first support intake.",
          goal: "Collect and route support details.",
          retrieval: {
            pdfQueries: ["support desk opening policy"],
            imageQueries: ["support desk"],
          },
          descriptionPlan: {
            rolePurpose: "You keep ticket intake clear and safe.",
            dayInLifeMoments: ["Open queue and review notes."],
            walkthroughSteps: ["Check request details."],
            exampleScenarioSeed: "A customer submits a high-urgency support request.",
            focusPoints: ["greeting"],
            vocabulary: ["ticket"],
            referenceFacts: [],
            questionThemes: ["Urgency"],
          },
          choicePlan: {
            decisionFocus: "Choose the best first action.",
            stageGoals: [],
          },
          classifyPlan: {
            binThemes: ["Urgent"],
            artifactFocus: "Tickets and routes",
          },
          interactionPlan: {
            personaRole: "Team Lead",
            scenario: "Lead asks why you routed the ticket.",
            objectives: ["Explain urgency choice"],
          },
        },
      ],
      completionSummary: "Learner practiced support intake routing.",
    },
    taskCount: 1,
    cluster: "Retail",
    role: "Customer Service Associate",
    state: null,
  });

  assert.equal(
    normalized.tasks[0]?.descriptionPlan.referenceFacts.length >=
      WORK_SIMULATION_OUTPUT_TARGETS.referenceFacts.min,
    true,
  );
  assert.equal(
    normalized.tasks[0]?.retrieval.imageQueries.length >=
      WORK_SIMULATION_OUTPUT_TARGETS.imageQueries.min,
    true,
  );
  assert.equal(
    normalized.tasks[0]?.interactionPlan.objectives.length >=
      WORK_SIMULATION_OUTPUT_TARGETS.interactionObjectives.min,
    true,
  );
});

test("description schema supports reference pack fields", () => {
  const parsed = descriptionSceneDraftSchema.parse({
    title: "Intake Role Overview",
    description: "Learn the intake role, flow, and first decisions.",
    markdown: "## Intake flow\n\nYou collect facts and route next steps.",
    anchors: [
      "identity verification",
      "urgency check",
      "handoff note",
      "team update",
      "next action",
    ],
    imageQueriesUsed: ["medical intake desk", "clinic check in"],
    referenceFacts: [
      "Identity comes first.",
      "Urgent signs escalate now.",
      "Notes must be clear and short.",
      "Handoff owner must be confirmed.",
      "Use plain wording with patients.",
      "Confirm next action before closing.",
    ],
    glossary: [
      { term: "triage", definition: "A quick check to sort urgency." },
      { term: "handoff", definition: "Passing work clearly to the next person." },
      { term: "intake", definition: "Collecting first details for care." },
      { term: "red flag", definition: "A sign that needs immediate action." },
    ],
    questionBank: [
      {
        question: "What detail must you confirm first?",
        purpose: "Check sequence awareness.",
      },
      {
        question: "When do you escalate to a nurse lead?",
        purpose: "Check urgent action decisions.",
      },
      {
        question: "How should a handoff note sound?",
        purpose: "Check clarity expectations.",
      },
      {
        question: "What is the final step before closing intake?",
        purpose: "Check completion workflow.",
      },
    ],
  });

  assert.equal(parsed.questionBank.length >= 4, true);
  assert.equal(parsed.glossary.length >= 4, true);
});

test("markdoc validator accepts new educational tags and keeps readability checks as warnings", async () => {
  const filler = Array.from(
    { length: 210 },
    (_, index) => `context${index + 1}.`,
  ).join(" ");

  const markdown = `
## Role
{% role_snapshot title="Role snapshot" role="Intake Specialist" purpose="Collect, verify, and route intake details." %}
You keep the first step of care accurate.
{% /role_snapshot %}

{% day_flow title="Day flow" %}
1. Start the queue.
2. Verify details.
3. Route next action.
{% /day_flow %}

{% scenario_walkthrough title="Scenario" scenario="A walk-in patient arrives with urgent symptoms." %}
Follow urgent routing protocol.
{% /scenario_walkthrough %}

{% term_cards title="Terms" %}
- triage: fast urgency check
- handoff: clear transfer of work
{% /term_cards %}

{% do_dont title="Do and don't" %}
Do confirm identity.
Don't skip urgency checks.
{% /do_dont %}

{% checkpoint title="Quick check" prompt="What should happen right after identity verification?" %}
Ask one clear question and choose the next action.
{% /checkpoint %}

${filler}
`;

  const result = await validateMarkdown(markdown);
  assert.equal(result.ok, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.warnings.length > 0, true);
});

test("markdoc validator rejects unsupported tags", async () => {
  const filler = Array.from(
    { length: 210 },
    (_, index) => `support${index + 1}.`,
  ).join(" ");

  const markdown = `
## Unsupported tag check
{% unknown_widget title="Nope" %}
This should fail.
{% /unknown_widget %}

${filler}
`;

  const result = await validateMarkdown(markdown);
  assert.equal(result.ok, false);
  assert.equal(result.errors.some((entry) => /tag|markdoc/i.test(entry)), true);
});

test("downstream prompts include description reference pack content", () => {
  const session = {
    name: "Retail Floor Basics",
    description: "Practice opening shift customer support flow.",
    goal: "Run the opening support loop confidently.",
  };
  const task = createWorkSimulationPlanSchema(1).parse({
    session,
    tasks: [
      {
        reference: "opening-floor-support",
        name: "Opening Support Loop",
        description: "Handle first customer requests at shift start.",
        goal: "Greet, assess, and route customer needs.",
        retrieval: {
          pdfQueries: ["What opening-shift conduct rules apply?"],
          imageQueries: ["retail floor opening", "store customer support", "service desk"],
        },
        descriptionPlan: {
          rolePurpose: "You guide customers to fast and accurate support.",
          dayInLifeMoments: [
            "Review open tickets.",
            "Greet first customers.",
            "Coordinate with stock and checkout teams.",
          ],
          walkthroughSteps: [
            "Open support board.",
            "Confirm customer request.",
            "Choose support path.",
            "Close with next step.",
          ],
          exampleScenarioSeed:
            "A customer needs an item exchange before checkout lines open.",
          focusPoints: ["greeting", "request clarity", "routing", "closing"],
          vocabulary: ["exchange", "support desk", "handoff", "ticket"],
          referenceFacts: [
            "Greeting comes before routing.",
            "Support desk confirms request details.",
            "Complex requests require ticket notes.",
            "Escalations go to floor lead.",
            "Handoffs include next step and owner.",
            "Close each interaction with a clear action.",
          ],
          questionThemes: ["Escalation timing", "Handoff clarity", "Customer update style"],
        },
        choicePlan: {
          decisionFocus: "Choose the best first response for support requests.",
          stageGoals: ["Assess request", "Pick support path"],
        },
        classifyPlan: {
          binThemes: ["Handle now", "Escalate"],
          artifactFocus: "Request types and response routes",
        },
        interactionPlan: {
          personaRole: "Floor Lead",
          scenario: "The lead asks the learner to explain support decisions.",
          objectives: [
            "Explain support path choice.",
            "Describe escalation decision clearly.",
          ],
        },
      },
    ],
    completionSummary: "Learner practiced opening support routing and escalation.",
  }).tasks[0];

  if (!task) {
    throw new Error("Task was not parsed.");
  }

  const descriptionReference = {
    title: "Opening Support Context",
    description: "Role overview and first-shift support flow.",
    markdown: "## Opening flow\n\nUse clear customer-first support steps.",
    anchors: ["greeting", "routing", "escalation", "handoff", "next action"],
    referenceFacts: [
      "Greeting comes before routing.",
      "Escalations go to floor lead.",
      "Close each interaction with a clear action.",
      "Support desk confirms request details.",
      "Complex requests require ticket notes.",
      "Handoffs include next step and owner.",
    ],
    glossary: [
      { term: "exchange", definition: "Replacing an item with the right one." },
      { term: "handoff", definition: "Passing support clearly to the next owner." },
      { term: "ticket", definition: "A written support record for follow-up." },
      { term: "escalation", definition: "Routing a complex issue to a lead." },
    ],
    questionBank: [
      {
        question: "When should you escalate?",
        purpose: "Check escalation judgment.",
      },
      {
        question: "What must a handoff include?",
        purpose: "Check handoff clarity.",
      },
      {
        question: "How should you close a support interaction?",
        purpose: "Check completion behavior.",
      },
      {
        question: "What is the first support action?",
        purpose: "Check sequence awareness.",
      },
    ],
  };

  const descriptionPrompt = buildDescriptionPrompt({
    cluster: "Retail",
    role: "Customer Service Associate",
    session,
    task,
    pdfContext: [],
  });
  const choicePrompt = buildChoicePrompt({
    cluster: "Retail",
    role: "Customer Service Associate",
    session,
    task,
    description: descriptionReference,
  });
  const interactionPrompt = buildInteractionPrompt({
    cluster: "Retail",
    role: "Customer Service Associate",
    session,
    task,
    description: descriptionReference,
    pdfContext: [],
  });

  assert.match(descriptionPrompt, /referenceFacts/i);
  assert.match(
    descriptionPrompt,
    new RegExp(
      `${WORK_SIMULATION_OUTPUT_TARGETS.descriptionReferenceFacts.min}-${WORK_SIMULATION_OUTPUT_TARGETS.descriptionReferenceFacts.max}`,
    ),
  );
  assert.match(choicePrompt, /Reference facts:/);
  assert.match(
    choicePrompt,
    new RegExp(
      `${WORK_SIMULATION_OUTPUT_TARGETS.choiceOptions.min}-${WORK_SIMULATION_OUTPUT_TARGETS.choiceOptions.max}`,
    ),
  );
  assert.match(interactionPrompt, /Question bank:/);
  assert.match(
    interactionPrompt,
    new RegExp(
      `${WORK_SIMULATION_OUTPUT_TARGETS.interactionObjectives.min}-${WORK_SIMULATION_OUTPUT_TARGETS.interactionObjectives.max}`,
    ),
  );
});

test("standard and ready-made pipelines both use shared prompt builders", async () => {
  const [runnerSource, readyMadeSource] = await Promise.all([
    readFile(
      new URL("../../../workflows/work-simulation/runner.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("./blueprint-generator.ts", import.meta.url), "utf8"),
  ]);

  for (const snippet of [
    "buildDescriptionPrompt({",
    "buildChoicePrompt({",
    "buildClassifyPrompt({",
    "buildInteractionPrompt({",
  ]) {
    assert.equal(runnerSource.includes(snippet), true);
    assert.equal(readyMadeSource.includes(snippet), true);
  }
});

test("scene scorer queue is non-blocking", () => {
  const result = queueSceneQualityEvaluation({
    sceneType: "DESCRIPTION",
    prompt: "Explain -> Example -> Ask",
    outputText: "A short output that should only trigger warnings.",
    cluster: "Retail",
    role: "Cashier",
    taskReference: "opening-task",
    taskId: "task-1",
    sessionId: "session-1",
  });

  assert.equal(result, undefined);
});
