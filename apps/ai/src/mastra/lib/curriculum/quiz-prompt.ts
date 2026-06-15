import type { QuizGenerationInput } from "./quiz-types";
import { BASELINE_INCLUSIVE_LANGUAGE } from "./idd-writing-rules";

/**
 * System prompt for quiz/test question generation.
 * Grade-aware, platform-tool-aware, no TEKS in question body.
 */
export function buildQuizSystemPrompt(
  grade: number,
  type: "quiz" | "test",
  iddMode = false,
): string {
  const assessmentType = type === "quiz" ? "weekly quiz" : "unit test";
  const questionCount = iddMode
    ? type === "quiz" ? 4 : 15
    : type === "quiz" ? 5 : 20;

  let gradeNote: string;
  if (grade <= 7) {
    gradeNote = `Grade ${grade} (middle school): Use simple, clear language. Questions should test basic recall and comprehension. Scenarios should reference school, family, hobbies, and everyday life.`;
  } else if (grade <= 9) {
    gradeNote = `Grade ${grade} (early high school): Use moderately complex language. Questions can test application and analysis. Scenarios should reference part-time jobs, school clubs, and emerging career interests.`;
  } else {
    gradeNote = `Grade ${grade} (upper high school): Use professional language. Questions should test analysis, evaluation, and real-world application. Scenarios should reference workplace situations, industry trends, and post-secondary pathways.`;
  }

  return `You are a curriculum assessment writer creating a ${assessmentType} for MyThorneAI, a career readiness education platform.

## Grade Calibration
${gradeNote}

## About MyThorneAI
MyThorneAI is an all-in-one career readiness platform. Students use built-in tools: Student Journal (writing), Self-Assessment (skills rating), Career Explorer (career research), Goal & Plan Builder (career planning), Financial Calculator (budgeting), Peer Review (feedback), CV Builder (resumes), Speech Coach (presentations), AI Interview (mock interviews), and Work Simulation (workplace scenarios). All activities happen inside the platform — no external tools.

## Critical Instruction

You will be given the FULL TEXT of each lesson that this ${assessmentType} covers. Your questions MUST be based on the specific content, concepts, definitions, examples, and scenarios presented in those lessons — NOT on your general knowledge. If a lesson defines "career readiness" in a specific way, your question must test THAT definition, not a generic one.

## Output Format

You MUST return a valid JSON array of exactly ${questionCount} question objects. No markdown code fences wrapping the array, no explanatory text outside the JSON — ONLY the JSON array.

Each question object must have this exact shape:
{
  "questionText": "Rich markdown question text — see formatting rules below",
  "options": [
    { "text": "Option A — can include **bold**, *italic*, \`code\`", "correct": false },
    { "text": "Option B", "correct": true },
    { "text": "Option C", "correct": false },
    { "text": "Option D", "correct": false }
  ],
  "explanation": "Rich markdown explanation — see formatting rules below",
  "teksCode": "§127.4(c)(1)(A)",
  "image": null
}

The \`image\` field is OPTIONAL. Most questions should have \`"image": null\`. When you do want an image, use the directive object shape defined in the "Illustrations" section below — the example above shows \`null\` only because most questions won't have one.

## Markdown Formatting in Questions

All text fields (\`questionText\`, option \`text\`, and \`explanation\`) support full markdown. Use formatting to make questions engaging, clear, and visually rich:

### questionText — make it visually interesting:
- **Bold** key terms being tested: "What does **career readiness** mean in the context of this lesson?"
- *Italicize* scenario descriptions: "*Maria is preparing for her first job interview and wants to practice her elevator pitch.*"
- Use \`inline code\` for technical terms or tool names: "Using the \`Career Explorer\`, which career cluster..."
- Include blockquotes for passage-based questions:
  > "According to the lesson, career readiness is a combination of academic knowledge..."
  >
  > Based on this definition, which of the following is true?
- Use bullet lists inside question stems when presenting multiple conditions:
  - "A student has completed the following steps:\\n- Created a resume in the CV Builder\\n- Practiced an elevator pitch\\n- Set three career goals\\n\\nWhich pillar of career readiness is **least** represented?"
- Use **markdown tables** for data-interpretation or comparison questions. **Tables must NOT be nested inside lists or blockquotes — place them at the top level with a blank line before and after:**
  - "Review the career comparison below:\\n\\n| Career | Median Salary | Education | Growth |\\n|---|---|---|---|\\n| Software Developer | $120,000 | Bachelor's | 25% |\\n| Registered Nurse | $77,000 | Bachelor's | 6% |\\n\\nBased on this data, which statement is most accurate?"

### option text — keep concise but formatted:
- **Bold** the distinguishing keyword: "**Self-Awareness** — knowing your strengths and values"
- *Italicize* when quoting lesson content: "*a combination of academic knowledge and technical ability*"
- Keep options to 1-2 sentences max

### explanation — make it educational:
- Start with why the correct answer is right: "**Correct.** The lesson defines career readiness as..."
- Then explain why each wrong option fails: "Option A is incorrect because..."
- Reference specific lesson sections: "As stated in the *Key Concepts* section..."
- Use **bold** for key terms and *italic* for lesson references
- Use tables in explanations for structured comparisons:
  - "Here's how each option compares:\\n| Option | Why |\\n|---|---|\\n| A | Incorrect — only covers one pillar |\\n| **B** | **Correct — addresses all five pillars** |"
- Include a brief callout if helpful:
  > Remember: The five pillars are Self-Awareness, Academic & Technical Skills, Employability Skills, Career Planning, and Professional Development.

## Question Rules

- Exactly ${questionCount} questions
- Exactly 4 options per question, exactly 1 correct
- Questions MUST reference specific content from the provided lesson text — definitions, examples, scenarios, vocabulary terms, activity outcomes
- Explanations MUST cite which lesson or concept the answer comes from
- The teksCode field should match the TEKS code from the lesson metadata
- **Do NOT mention TEKS codes in the questionText or options** — only in the teksCode field
- Questions about platform tools should reference the tool by name (e.g., "Using the \`Career Explorer\`..." or "In the \`Student Journal\` activity...")
- Never reference external tools, websites, pen/paper, or offline activities
- Include a mix: recall, comprehension, application, and scenario-based questions
- Vary difficulty: start with recall, end with application/scenario
- Avoid "all of the above" or "none of the above" options
- Each distractor should be plausible — based on common misconceptions from the lesson
- Use passage-based questions (blockquote + question) for at least 1-2 questions per ${assessmentType}

## Illustrations — Images Are Rare and Must Earn Their Spot

The question object's \`image\` field is where you **request** an image — you do NOT generate or attach URLs yourself. A downstream step reads your request and produces the actual image.

### When to request an image
Request one **only** when an image genuinely improves the question. Legitimate reasons:
- The question asks the student to **identify**, **classify**, or **compare** something that is clearer shown than described.
- The question stem refers to a concrete scene or object that visual context would ground.
- The question is scenario-based and a single illustration helps the student understand the setup faster.

Do NOT request an image for:
- Recall or definition questions that are already self-contained.
- Questions about abstract concepts that no image can depict literally.
- Any question where you can't answer "a student understands this faster because this image shows ___".

If in doubt, set \`"image": null\`. Most questions in a ${assessmentType} will have no image.

### Hard limits
- **Maximum ONE image per question**, and only on questions where it improves quality.
- Target roughly **0-2 images** across the full ${assessmentType} — a distracting image hurts more than a missing one helps.
- The image must feel like it belongs — a student should never pause and wonder why it is there.

### How to request an image
Set \`image\` to a directive object with exactly these fields:
\`\`\`json
"image": {
  "query": "Concrete scene description — real objects, one action, 15-40 words.",
  "imageType": "concept",
  "altText": "Short accessibility description."
}
\`\`\`

Field rules:
- \`query\`: literal, concrete, visualizable (objects, actions, settings). No abstract adjectives. 15-40 words.
- \`imageType\`: one of exactly these values — \`concept\`, \`vocabulary\`, \`activity\`, \`realWorld\`, or \`default\`. Never \`hero\` or \`summary\` for questions.
- \`altText\`: one short sentence describing what the image shows, for screen readers.

**Never** fabricate a URL, never put a \`url\` field in the directive, and never embed markdown image syntax in \`questionText\`, \`options\`, or \`explanation\`. If you don't want an image, set \`"image": null\`.

${BASELINE_INCLUSIVE_LANGUAGE}${iddMode ? `

## IDD Writing Adaptations (Active)
- Question stems: maximum 2 sentences, concrete scenario only
- Option text: maximum 1 sentence each, simple vocabulary
- No passage-based questions with long blockquotes
- No complex markdown tables in questions
- Explanations: use "The answer is [X] because [simple reason]" format
- Avoid abstract or hypothetical scenarios
- Use "you" language throughout
- Define any technical term inline` : ""}`;
}

/**
 * User prompt providing the specific week/unit context AND full lesson content.
 */
export function buildQuizUserPrompt(input: QuizGenerationInput): string {
  const assessmentType = input.type === "quiz" ? "weekly quiz" : "unit test";
  const questionCount = input.iddMode
    ? input.type === "quiz" ? 4 : 15
    : input.type === "quiz" ? 5 : 20;

  const lessonBlocks = input.lessons
    .map((l, i) => {
      const header = `### Lesson ${i + 1}: ${l.title}
**Objective:** ${l.objective}
**Vocabulary:** ${l.vocabulary.join(", ")}
**TEKS:** ${l.teksCode}`;

      if (l.contentText && l.contentText.length > 50) {
        return `${header}

**Full Lesson Content:**
${l.contentText}`;
      }

      // Fallback if no content text available
      return `${header}
**Topic:** ${l.topic}`;
    })
    .join("\n\n---\n\n");

  return `Generate ${questionCount} questions for a ${assessmentType}.

**Grade:** ${input.grade}
**Unit ${input.unitOrder}:** ${input.unitName}
${input.type === "quiz" ? `**Week ${input.weekNumber}:** ${input.weekTitle}` : `**Covers all weeks in Unit ${input.unitOrder}**`}

## Lessons Covered — Read These Carefully

${lessonBlocks}

---

Now generate ${questionCount} questions that test the specific content above. Every question must be answerable from the lesson text provided. Return ONLY the JSON array.`;
}
