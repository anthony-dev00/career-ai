import type { PdfContextMatch } from "../search/search-pdf-context";
import type { SimulationGenerationState } from "../types/session";

export const WORK_SIMULATION_STYLE_GUIDE = `
Audience: neurodiverse high-school learners who read at a grade 5-6 level.
Keep language warm, practical, concrete, and confidence-building.

## IEP-aligned writing rules (apply in ALL scenes)
- Maximum sentence length: 15 words. Break longer sentences into two.
- Maximum paragraph length: 3 sentences. One idea per paragraph.
- One idea per bullet point.
- Use "you" language: "You will check the cooler" — not "The employee should check the cooler."
- Use present tense: "You check the temperature" — not "You would check the temperature."
- Repeat key terms exactly. Do NOT swap synonyms for technical vocabulary.
  If you said "POS," always say "POS" — never switch to "register" or "checkout terminal."
- Support-first ordering: Why → What → How.
  Example: "This keeps food safe. → Check the cooler temperature. → Look at the screen on the front of the cooler."
- Bold the first use of every key term: **POS** means Point of Sale.
- No idioms, metaphors, or figurative language.
- No questions that start with "Can you imagine…" or "Think about a time when…"
- Define every technical term immediately in plain language the first time it appears.

## Unified writing contract (all scenes)
- Use plain language and short sentences.
- Use support-first wording in this order: purpose, steps, goal.
- Keep learner-facing text free of disability-framework labels.
- Reuse established facts across scenes — do not invent new people, policies, numbers, or tools.
- Keep every task grounded in realistic workflow moments for the chosen role and cluster.
- Teach the job directly. Describe what the role does, how work flows, and how decisions are made.
- Use the teaching pattern: Explain → Example → Ask.

## Hard negative rules
- Do not mention platform limits, sensory limits, or missing tools.
- Do not write lines like "you cannot feel/touch/hear" or similar.
- Do not include meta commentary about how simulations are generated.
- Do not introduce facts that are not established in role context, description context, or retrieved support.
- Do not ask the user to imagine, feel empathy, or picture sensory details. Everything happens on screen as text and UI.
`.trim();

export const MARKDOC_FORMAT_REFERENCE = `
## Markdoc formatting reference — STRICT rules

Markdoc is a Markdown superset. Custom tags use \`{% tag %}\` syntax, NOT HTML or bracket syntax.

### Line-break & spacing rules (CRITICAL)
- Every heading (\`#\`, \`##\`, \`###\`) MUST be on its own line with a blank line before AND after it.
- Every paragraph MUST be separated by a blank line (double newline \\n\\n).
- Bullet lists: each item on its own line, blank line before and after the list.
- Ordered lists: each item on its own line, blank line before and after the list.
- Block-level custom tags (\`{% tag %}\`…\`{% /tag %}\`) MUST have a blank line before the opening tag AND after the closing tag.
- Content INSIDE block tags must start on a new line after the opening tag.
- NEVER run headings, paragraphs, lists, or tags together on one continuous line.
- Tables need a blank line before and after.
- Blockquotes (\`>\`) need a blank line before and after.
- Divider (\`---\`) needs a blank line before and after.
- Code fences (\`\`\`\`) need a blank line before and after.

### Custom tag syntax

**Block tags** (contain inner Markdown content):
\`\`\`
{% callout type="info" title="Title here" %}
Content goes here. Can include **bold**, lists, etc.
{% /callout %}
\`\`\`

\`\`\`
{% spotlight title="Key Insight" eyebrow="Did you know?" %}
This content is highlighted for the learner.
{% /spotlight %}
\`\`\`

\`\`\`
{% role_snapshot title="Your Role" role="Junior Barista" purpose="Prepare drinks and greet customers" %}
As a Junior Barista at a busy café, you work alongside a team to serve
customers quickly and accurately. You report to the Shift Lead.
{% /role_snapshot %}
\`\`\`

\`\`\`
{% day_flow title="A Typical Morning Shift" %}
1. **7:00 AM** — Clock in, put on your apron, wash your hands.
2. **7:15 AM** — Check the prep list and restock milk, cups, and lids.
3. **7:30 AM** — Café opens. Greet the first customers with a smile.
4. **9:00 AM** — Morning rush slows. Wipe counters, refill syrups.
5. **10:00 AM** — Take your 15-minute break.
{% /day_flow %}
\`\`\`

\`\`\`
{% scenario_walkthrough title="Handling a Wrong Order" scenario="A customer says their latte should have been iced, not hot." %}
1. **Listen** — Let the customer finish speaking. Do not interrupt.
2. **Apologise** — Say "I'm sorry about that. Let me fix it for you right away."
3. **Remake** — Prepare the correct iced latte. Double-check the cup label.
4. **Confirm** — Hand it over and ask "Is there anything else I can help with?"
{% /scenario_walkthrough %}
\`\`\`

\`\`\`
{% term_cards title="Key Café Terms" %}
- **POS** — Point of Sale. The screen where you ring up orders.
- **Shot** — A single serving of espresso (about 30 mL).
- **Steaming** — Heating milk with the steam wand until it is frothy.
- **Drip tray** — The tray under the espresso machine that catches drips.
{% /term_cards %}
\`\`\`

\`\`\`
{% do_dont title="Customer Greeting" %}
**Do:**
- Make eye contact and smile.
- Say "Welcome! What can I get started for you?"
- Repeat the order back to confirm.

**Don't:**
- Look at your phone while a customer is waiting.
- Rush the customer or finish their sentence.
- Forget to repeat the order.
{% /do_dont %}
\`\`\`

\`\`\`
{% checkpoint title="Quick Check" prompt="What should you do FIRST when a customer says their order is wrong?" %}
Think about the steps you just read. Which one comes first?
{% /checkpoint %}
\`\`\`

**Void tags** (self-closing, no inner content):
\`\`\`
{% stat label="Average drinks per shift" value="120" trend="up" /%}
{% cta href="#next-section" label="Continue to the walkthrough" /%}
{% audio src="https://example.com/greeting.mp3" title="Example greeting" /%}
{% video src="https://example.com/demo.mp4" title="Espresso demo" caption="Watch how to pull a shot" /%}
\`\`\`

### Approved tags — ONLY use these
Block tags: callout, spotlight, role_snapshot, day_flow, scenario_walkthrough, term_cards, do_dont, checkpoint
Void tags: audio, video, stat, cta

### Tag rendering — what the learner sees
- **role_snapshot** → indigo card with role title and purpose header, body content below
- **day_flow** → amber timeline card showing the daily schedule flow
- **scenario_walkthrough** → emerald walkthrough card with a scenario subtitle and numbered steps
- **term_cards** → violet card with a 2-column grid of vocabulary terms
- **do_dont** → divided card showing do's and don'ts side by side
- **checkpoint** → sky-blue dashed-border card with a knowledge check prompt in a quote block
- **callout** → coloured alert box (info=blue, success=green, warning=amber, danger=red)
- **spotlight** → gradient card highlighting a key insight
- **stat** → inline statistic badge with label, value, and trend arrow
- **cta** → action button panel
`.trim();

export const DESCRIPTION_SCENE_RULES = `
Description scene requirements:

## Your mission
Write a short, self-contained textbook chapter about this specific job task.
When the learner finishes reading, they must know enough to answer ANY question about the role,
the workflow, the tools, the terms, and the decisions involved — without looking anywhere else.

Think of it as a "Day 1 Orientation Handbook" page. It must:
- Introduce WHO the learner is and WHERE they work (concrete names, places).
- Explain WHAT happens during a typical shift moment related to this task.
- Walk through HOW a specific real scenario plays out, step by step.
- Define EVERY technical term in plain language the first time it appears.
- State concrete numbers, times, and rules the learner will be quizzed on later.

The learner should be able to read this page in 3-5 minutes and feel ready.

Every downstream scene (choice quiz, classify sorting, interaction conversation) draws
ONLY from what you write here. If you don't teach it, the learner can't answer it.

## Fact-density targets (MUST meet all)
- Name at least **2 people** by full name with role titles (e.g., "Team Lead Jordan Wu", "Dr. Amina Okafor").
- Name **1 specific workplace** with a realistic name (e.g., "Sunrise Medical Centre", "GreenLeaf Garden Supply").
- State at least **4 concrete numbers** (times, temperatures, counts, measurements, prices).
- Define at least **4 job-specific terms** in plain language using bold + inline definition.
- Describe at least **1 step-by-step procedure** with 3-5 numbered steps.
- Include at least **1 "what to do / what NOT to do"** contrast.
- Include at least **1 quick-check question** the learner can answer from this page alone.

## Content targets
- Generate the canonical teaching source for this task.
- Write rich Markdoc using approved tags only (see Markdoc formatting reference).
- Aim for 500-700 words of teaching content.
- Prioritise teaching density over formatting variety.

## Formatting guidance
- Use approved Markdoc tags where they **naturally fit** the content. You do NOT need to use every available tag.
- Prioritise readability: short paragraphs (1-3 sentences), clear headings, bullet lists for steps.
- Use \`{% role_snapshot %}\` to introduce the role.
- Use \`{% term_cards %}\` when you have 4+ terms to define together.
- Use \`{% scenario_walkthrough %}\` when you have a step-by-step procedure.
- Use \`{% day_flow %}\` when showing a timeline of shift moments.
- Use \`{% do_dont %}\` when contrasting correct vs. incorrect actions.
- Use \`{% checkpoint %}\` for the quick-check question.
- Use \`{% callout %}\` for a safety note, tip, or important reminder.
- If a tag would feel forced or break the reading flow, use plain Markdown instead.
- Include at least 2 headings (## level) and at least one divider (---) between major sections.
- Bold (**) every key term when first introduced in flowing text.
- Images are optional. If search_scene_images returns good matches, embed 1-2 at natural break points.
- Tables are optional. Use only if the content naturally calls for a comparison grid.
- Blockquotes are optional. Use only for a natural dialogue snippet.

## Names & specificity rules
- Invent realistic full names for people: "Carlos Rivera", "Dr. Amina Okafor", "Team Lead Jordan Wu".
- Name specific workplaces: "Sunrise Medical Centre", "GreenLeaf Garden Supply", "BlueStar Logistics Warehouse".
- Use concrete numbers: "You serve about 85 customers per shift", "The cooler must stay between 2°C and 4°C".
- Reference real tools and equipment by name: "the Clover POS system", "a Baxter IV pump", "the forklift pre-check form".

## Reference pack (structured output)
- Provide \`anchors\`: key reusable terms and facts for later scenes.
- Provide \`referenceFacts\`: concrete statements that downstream scenes can directly quiz on.
  Each reference fact should be a single testable sentence (e.g., "The cooler must stay between 2°C and 4°C").
- Provide \`glossary\`: term/definition pairs covering every technical word used.
- Provide \`questionBank\`: question/purpose pairs answerable from this scene alone.
  Each question must require recalling exactly ONE specific fact from the content.
- Ensure downstream scenes can be built entirely from these artifacts.

## Formatting quality
- Follow ALL spacing rules from the Markdoc formatting reference.
- Every section must be separated by blank lines.
- Never collapse multiple sections into a single line or paragraph.
`.trim();

export const CHOICE_SCENE_RULES = `
Choice scene requirements:

## Purpose
This is the "pop quiz" after the textbook chapter. The learner just read the description scene.
They can still see the description in a reference panel on screen while answering.
Design questions that reward reading carefully — not memorisation or outside knowledge.

## Structure
- Create 1-3 stages (prefer 1 stage unless the task naturally has distinct decision points).
- Each stage must have 4-5 options (prefer 5 when the task supports it).
- Each stage must declare exactly one correct option id.

## Difficulty calibration — CRITICAL for easy 90+
- The correct answer must be DIRECTLY STATED or CLEARLY TAUGHT in the description scene.
  It should be recognisable to someone who read the description once.
- Wrong options (distractors) must be OBVIOUSLY WRONG to someone who read the description.
- Distractor pattern:
  1 correct answer,
  1 "close but opposite" (contradicts a specific fact),
  1 "different role/context" (true elsewhere but not for this role),
  1-2 "sounds professional but is fabricated" (plausible-sounding but not in the description).
- Do NOT require the learner to make subtle inferences, combine multiple facts, or apply knowledge to novel situations.
- Each stage question must be answerable by recalling ONE specific fact from the description.
- Frame each stage as: "Based on what you just read, which of these is correct?"

## Grounding rules
- Use the questionBank from the description reference pack as the basis for stage questions.
- Every option must be grounded in the established description scene and reference pack.
- Every stage must map to at least one description reference fact.
- Do not introduce new job facts, people, numbers, or tools not in the description.
- Keep options short and distinct.
- Attach an image reference to every option if search_scene_images returns results.
`.trim();

export const CLASSIFY_SCENE_RULES = `
Classify scene requirements:

## Purpose
This is the "sorting exercise" after the textbook chapter. The learner drags items into bins.
They can still see the description in a reference panel on screen while sorting.
Design bins and items so that anyone who read the description can sort correctly without guessing.

## Structure
- Create 2-3 bins and 5-8 items.
- Every item must map to exactly one valid bin.

## Difficulty calibration — CRITICAL for easy 90+
- Bins must be CATEGORICALLY DISTINCT — they must never overlap.
  Good: "Safety Equipment" vs "Cleaning Supplies."
  Bad: "Important Tasks" vs "Priority Tasks."
- Every item must CLEARLY BELONG to exactly one bin based on what was taught in the description.
- Use items that are EXACT TERMS or OBJECTS mentioned in the description scene, not paraphrased versions.
  If the description mentions "the Clover POS system," the item should say "Clover POS system," not "point of sale terminal."
- Avoid trick items. Every item should be sortable by a learner who read the description once without deep analysis.
- Bin descriptions should include a 1-sentence definition so the learner knows what goes where.

## Grounding rules
- Items should primarily be glossary terms or reference facts from the description reference pack.
- Every item must be grounded in the established description scene and glossary/reference facts.
- Do not introduce new job facts, terms, or equipment not in the description.
- Attach an image reference to every item if search_scene_images returns results.
`.trim();

export const INTERACTION_SCENE_RULES = `
Interaction scene requirements:

## Purpose
This is the "practice conversation" after the textbook chapter. The learner speaks with a
simulated persona (coworker, supervisor, customer) and applies what they read.
They can still see the description in a reference panel on screen during the call.
Design the interaction so the learner can succeed by recalling facts from the description.

## Structure
- Create a role-based conversational interaction.
- Provide a complete persona, briefing, objectives, rubric, and limits object.
- Include a selected voice in persona.voice (call list_voices first).

## Difficulty calibration — CRITICAL for easy 90+
- Objectives must be COMPLETION-BASED, not performance-based.
  Good: "Tell the customer the store opens at 7 AM."
  Bad: "Demonstrate professional communication skills."
- Each objective must map to ONE specific fact or action from the description scene.
- The persona should be FRIENDLY AND GUIDING, not adversarial or testing.
- The persona's opening line should HINT at what the learner needs to say.
  Example: "Hey, I was wondering what time you all open?" → learner recalls "7 AM" from description.
- Rubric items should reward EFFORT AND BASIC RECALL, not polish or eloquence.
- Set readingLevel to "grade-5" and difficulty to "introductory."
- Objectives should be achievable in 2-3 turns each (not requiring extended conversation).
- The persona style must include guidance like: "Speak simply. Give the learner time. If they struggle, gently guide them toward the answer."

## Grounding rules
- Keep the exchange grounded in the established description scene and reference pack.
- Objectives and prompts must be answerable from description context only.
- Use the teaching pattern Explain → Example → Ask in coaching phrasing.
- Do not require sensory experiences or external knowledge.
- Use role labels/titles from the description (e.g., "Shift Lead", "Dr. Okafor") — not newly invented names.
- Keep objectives concrete and learner-facing.
- Do not mention platform limitations, sensory limitations, or generation mechanics.
`.trim();

export function buildPdfContextQuery(
  state: SimulationGenerationState,
  clusterOverride?: string | null,
  roleOverride?: string | null,
) {
  const parts: string[] = [];
  const cluster = clusterOverride ?? state.session.cluster;
  const role = roleOverride ?? state.session.role;

  function pushUnique(value?: string | null, prefix?: string) {
    if (typeof value !== "string") {
      return;
    }

    const trimmed = value.trim();
    if (!trimmed.length) {
      return;
    }

    if (prefix) {
      parts.push(`${prefix} ${trimmed}`);
      return;
    }

    parts.push(trimmed);
  }

  pushUnique(cluster, "Career cluster:");
  pushUnique(role, "Role focus:");
  pushUnique(state.session.description);

  const taskSummaries = state.tasks
    .map((task) => {
      const fragments: string[] = [];

      if (task.name) {
        fragments.push(task.name.trim());
      }

      if (task.description) {
        fragments.push(task.description.trim());
      }

      if (task.goal) {
        fragments.push(`Goal: ${task.goal.trim()}`);
      }

      return fragments.join(" — ");
    })
    .filter((summary) => summary.trim().length > 0);

  if (taskSummaries.length > 0) {
    parts.push(`Simulation tasks: ${taskSummaries.join(" | ")}`);
  }

  return Array.from(new Set(parts.map((item) => item.trim()))).join(" ");
}

export function formatPdfContextForPrompt(matches: PdfContextMatch[]) {
  if (!matches.length) {
    return "No supporting PDF context was prefetched.";
  }

  return matches
    .map((match, index) => {
      const headerParts = [`[${index + 1}] score ${match.score.toFixed(3)}`];

      if (match.source) {
        headerParts.push(match.source);
      }

      if (typeof match.page === "number") {
        headerParts.push(`page ${match.page}`);
      }

      const body = match.text
        ? match.text.trim().replace(/\s+/g, " ")
        : "Excerpt unavailable.";

      return `${headerParts.join(" • ")}\n${body}`;
    })
    .join("\n\n");
}
