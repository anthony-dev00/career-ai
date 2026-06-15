import { z } from "zod";
import { init } from "@mastra/inngest";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";
import { inngest } from "../../inngest";
import { createCurriculumQuizWriterAgent } from "../../agents/curriculum";
import {
  buildQuizSystemPrompt,
  buildQuizUserPrompt,
} from "../../lib/curriculum/quiz-prompt";
import fs from "node:fs";
import path from "node:path";
import {
  MAX_GENERATION_RETRIES,
  generatedContentDir,
  LESSON_WRITER_MODEL,
} from "../../lib/curriculum/constants";
import {
  CURRICULUM_QUIZ_WORKFLOW_ID,
  GENERATE_QUIZ_QUESTIONS_STEP_ID,
  GENERATE_QUIZ_IMAGES_STEP_ID,
  PERSIST_QUIZ_QUESTIONS_STEP_ID,
} from "./constants";
import {
  extractErrorMessage,
  retryWithBackoff,
  isTransientDatabaseError,
  isTransientFilesystemError,
} from "../../lib/curriculum/error-utils";
import {
  isCircuitOpen,
  recordFailure,
  recordSuccess,
} from "../../lib/curriculum/circuit-breaker";
import {
  generateImage,
  CURRICULUM_IMAGE_PRESETS,
  type CurriculumImageType,
} from "../../lib/image-generation";
import type { Prisma } from "@thorneai/db";
import type {
  QuizGenerationInput,
  GeneratedQuestion,
} from "../../lib/curriculum/quiz-types";

const { createWorkflow, createStep } = init(inngest);

// Breaker key is shared across every quiz/test in the batch so repeated
// infra failures (auth, quota, network) trip fast instead of burning
// N×retries×concurrency worth of credits before the batch finalizes.
const BREAKER_KEY = CURRICULUM_QUIZ_WORKFLOW_ID;

// Quiz images are chosen by the agent but generated out-of-band in a
// dedicated step. The agent emits a structured directive
// ({ query, imageType, altText }) instead of calling an image tool
// inline — same reasoning as the lesson workflow: agent tool loops
// can't tolerate minutes-long fal.ai calls, and image failures should
// degrade gracefully without failing the whole question batch.
const QUIZ_IMAGE_TYPES = [
  "concept",
  "vocabulary",
  "activity",
  "realWorld",
  "default",
] as const satisfies readonly CurriculumImageType[];

// ─── Schemas ────────────────────────────────────────────────────

const lessonSummarySchema = z.object({
  title: z.string(),
  objective: z.string(),
  teksCode: z.string(),
  vocabulary: z.array(z.string()),
  topic: z.string(),
  contentText: z.string().default(""),
});

const quizInputSchema = z.object({
  templateSlug: z.string(),
  familySlug: z.string(),
  daysPerWeek: z.number().int().min(2).max(6),
  grade: z.number().int().min(6).max(12),
  version: z.number().int().positive(),
  unitOrder: z.number().int(),
  unitName: z.string(),
  weekNumber: z.number().int(),
  weekTitle: z.string(),
  type: z.enum(["quiz", "test"]),
  lessons: z.array(lessonSummarySchema),
  force: z.boolean(),
  iddMode: z.boolean(),
});

const optionSchema = z.object({
  text: z.string(),
  correct: z.boolean(),
});

// Directive-phase question: image is an unresolved request the agent
// wrote, not a real URL.
const imageDirectiveSchema = z
  .object({
    query: z.string(),
    imageType: z.enum(QUIZ_IMAGE_TYPES),
    altText: z.string(),
  })
  .nullable()
  .optional();

// Resolved-phase question: image (if any) has real fal.ai URL + desc.
const resolvedImageSchema = z
  .object({
    url: z.string(),
    description: z.string(),
  })
  .nullable()
  .optional();

const directiveQuestionSchema = z.object({
  questionText: z.string(),
  options: z.array(optionSchema),
  explanation: z.string(),
  teksCode: z.string(),
  image: imageDirectiveSchema,
});

const resolvedQuestionSchema = z.object({
  questionText: z.string(),
  options: z.array(optionSchema),
  explanation: z.string(),
  teksCode: z.string(),
  image: resolvedImageSchema,
});

// Error carrier: intermediate step schemas gain `_error` so a step can
// short-circuit downstream work without throwing. Mastra `.then()`
// would propagate a throw and abort the whole batch — graceful error
// plumbing keeps sibling quizzes alive.
const questionsGeneratedSchema = quizInputSchema.extend({
  questions: z.array(directiveQuestionSchema),
  _error: z.string().nullable().default(null),
});

const questionsImagedSchema = quizInputSchema.extend({
  questions: z.array(resolvedQuestionSchema),
  _error: z.string().nullable().default(null),
});

const quizResultSchema = z.object({
  templateSlug: z.string(),
  grade: z.number(),
  unitOrder: z.number(),
  weekNumber: z.number(),
  type: z.enum(["quiz", "test"]),
  questionCount: z.number(),
  status: z.enum(["generated", "skipped", "error"]),
  error: z.string().nullable(),
});

// Directive-phase shape emitted by the LLM before image resolution.
type DirectiveQuestion = z.infer<typeof directiveQuestionSchema>;

// ─── Step 1: Generate questions via LLM (no image tool) ──────────

const generateQuestionsStep = createStep({
  id: GENERATE_QUIZ_QUESTIONS_STEP_ID,
  inputSchema: quizInputSchema,
  outputSchema: questionsGeneratedSchema,
  execute: async ({ inputData }) => {
    const input = inputData as QuizGenerationInput;

    if (isCircuitOpen(BREAKER_KEY)) {
      const msg =
        "Curriculum quiz circuit breaker is OPEN (too many consecutive failures). Skipping.";
      return { ...input, questions: [], _error: msg };
    }

    const systemPrompt = buildQuizSystemPrompt(
      input.grade,
      input.type,
      input.iddMode,
    );
    const userPrompt = buildQuizUserPrompt(input);

    // No image tool bound — images are generated in the dedicated step
    // below from structured directives the agent puts on each question.
    const agent = createCurriculumQuizWriterAgent();

    let lastError: string | null = null;

    for (let attempt = 0; attempt <= MAX_GENERATION_RETRIES; attempt++) {
      try {
        // Wrap Mastra agent.generate in our gen_ai-semconv span so
        // LLMCostSpanProcessor records cost. See agent-runner.ts for the
        // same pattern.
        // Provider derived from LESSON_WRITER_MODEL (shared with quiz writer
        // agent). Defaults to anthropic since claude-sonnet-4-6 is the
        // default model.
        const prefix = LESSON_WRITER_MODEL.split("/")[0];
        const provider: "anthropic" | "openai" | "google" | "fal" =
          prefix === "openai" ||
          prefix === "google" ||
          prefix === "fal"
            ? prefix
            : "anthropic";
        const wrapped = await withLLMSpan(
          {
            system: provider,
            model: "unknown", // overridden post-call
            operation: "chat",
            tenantId: "unknown", // batch run, no per-tenant context
            promptTemplate:
              input.type === "quiz"
                ? "curriculum-quiz-writer-v1"
                : "curriculum-test-writer-v1",
            sourceModule: SOURCE_MODULES.CURRICULUM_QUIZ,
            sourceType: "curriculum_quiz",
            sourceId: `${input.templateSlug}/grade-${input.grade}/v${input.version}/u${input.unitOrder}-w${input.weekNumber}-${input.type}`,
          },
          async () => {
            const result = (await agent.generate(userPrompt, {
              instructions: systemPrompt,
            })) as {
              text?: string;
              totalUsage?: { inputTokens?: number; outputTokens?: number };
              usage?: { inputTokens?: number; outputTokens?: number };
              finishReason?: string;
              response?: { modelId?: string };
            };
            const usage = result.totalUsage ?? result.usage;
            return {
              text: result.text,
              inputTokens: usage?.inputTokens,
              outputTokens: usage?.outputTokens,
              finishReason: result.finishReason,
              model: result.response?.modelId?.replace(/^[^/]+\//, ""),
            };
          },
        );

        const raw = (wrapped.text ?? "").trim();
        const jsonStr = raw
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```\s*$/, "")
          .trim();

        const parsed = JSON.parse(jsonStr) as DirectiveQuestion[];

        const expectedCount = input.iddMode
          ? input.type === "quiz" ? 4 : 15
          : input.type === "quiz" ? 5 : 20;

        if (!Array.isArray(parsed)) {
          throw new Error("Response is not a JSON array");
        }
        if (parsed.length < expectedCount) {
          throw new Error(
            `Expected ${expectedCount} questions, got ${parsed.length}`,
          );
        }
        if (parsed.length > expectedCount) {
          parsed.length = expectedCount;
        }

        for (let i = 0; i < parsed.length; i++) {
          const q = parsed[i];
          if (!q.questionText || !q.options || !q.explanation) {
            throw new Error(`Question ${i + 1} missing required fields`);
          }
          if (q.options.length !== 4) {
            throw new Error(
              `Question ${i + 1} has ${q.options.length} options, expected 4`,
            );
          }
          const correctCount = q.options.filter((o) => o.correct).length;
          if (correctCount !== 1) {
            throw new Error(
              `Question ${i + 1} has ${correctCount} correct answers, expected 1`,
            );
          }
        }

        return { ...input, questions: parsed, _error: null };
      } catch (err) {
        lastError = extractErrorMessage(err);
        if (attempt < MAX_GENERATION_RETRIES) continue;
      }
    }

    const { tripped } = recordFailure(BREAKER_KEY);
    const errorMsg = `Quiz generation failed after ${MAX_GENERATION_RETRIES + 1} attempts: ${lastError}${tripped ? " [CIRCUIT TRIPPED]" : ""}`;

    return { ...input, questions: [], _error: errorMsg };
  },
});

// ─── Step 2: Resolve image directives to real fal.ai URLs ───────

const generateQuizImagesStep = createStep({
  id: GENERATE_QUIZ_IMAGES_STEP_ID,
  inputSchema: questionsGeneratedSchema,
  outputSchema: questionsImagedSchema,
  execute: async ({ inputData }) => {
    if (inputData._error) {
      return { ...inputData, questions: [], _error: inputData._error };
    }

    const input = inputData as QuizGenerationInput & {
      questions: DirectiveQuestion[];
    };

    const withImages = input.questions.filter((q) => q.image != null);
    if (withImages.length === 0) {
      // No directives — pass through with image: null on everything.
      const stripped: z.infer<typeof resolvedQuestionSchema>[] =
        input.questions.map((q) => ({
          questionText: q.questionText,
          options: q.options,
          explanation: q.explanation,
          teksCode: q.teksCode,
          image: null,
        }));
      return { ...input, questions: stripped, _error: null };
    }

    const sessionId = `${input.templateSlug}/grade-${input.grade}/v${input.version}/u${input.unitOrder}-w${input.weekNumber}-${input.type}`;
    const validPresetKeys = Object.keys(
      CURRICULUM_IMAGE_PRESETS,
    ) as CurriculumImageType[];

    const resolved = await Promise.all(
      input.questions.map(async (q, idx) => {
        if (!q.image) {
          return {
            questionText: q.questionText,
            options: q.options,
            explanation: q.explanation,
            teksCode: q.teksCode,
            image: null,
          } satisfies z.infer<typeof resolvedQuestionSchema>;
        }

        const directive = q.image;
        const presetKey: CurriculumImageType = validPresetKeys.includes(
          directive.imageType,
        )
          ? directive.imageType
          : "default";

        try {
          const result = await generateImage(directive.query, {
            feature: "curriculum",
            presetKey,
            title: `Question ${idx + 1}`,
            goal: directive.altText,
            sessionId,
          });
          const url = result.images[0]?.url;
          return {
            questionText: q.questionText,
            options: q.options,
            explanation: q.explanation,
            teksCode: q.teksCode,
            image: url
              ? { url, description: directive.altText }
              : null,
          } satisfies z.infer<typeof resolvedQuestionSchema>;
        } catch (err) {
          // generateImage is engineered not to throw, but belt-and-
          // suspenders: on any unexpected failure we drop the image
          // rather than failing the whole quiz.
          console.warn(
            `[generate-quiz-images] Directive failed for Q${idx + 1} "${directive.query.slice(0, 60)}": ${extractErrorMessage(err)}`,
          );
          return {
            questionText: q.questionText,
            options: q.options,
            explanation: q.explanation,
            teksCode: q.teksCode,
            image: null,
          } satisfies z.infer<typeof resolvedQuestionSchema>;
        }
      }),
    );

    return { ...input, questions: resolved, _error: null };
  },
});

// ─── Step 3: Persist questions to filesystem + database ─────────

const persistQuestionsStep = createStep({
  id: PERSIST_QUIZ_QUESTIONS_STEP_ID,
  inputSchema: questionsImagedSchema,
  outputSchema: quizResultSchema,
  execute: async ({ inputData }) => {
    // Upstream error short-circuit. Breaker already recorded the
    // failure at the original step; don't double-count here.
    if (inputData._error) {
      return {
        templateSlug: inputData.templateSlug,
        grade: inputData.grade,
        unitOrder: inputData.unitOrder,
        weekNumber: inputData.weekNumber,
        type: inputData.type,
        questionCount: 0,
        status: "error" as const,
        error: inputData._error,
      };
    }

    const { prisma } = await import("@thorneai/db");
    const input = inputData as QuizGenerationInput & {
      questions: GeneratedQuestion[];
    };

    // ── Find parent week ────────────────────────────────────────
    let week: Awaited<ReturnType<typeof prisma.curriculumWeek.findFirst>>;
    try {
      week = await retryWithBackoff(
        () =>
          prisma.curriculumWeek.findFirst({
            where: {
              unit: {
                template: { slug: input.templateSlug },
                order: input.unitOrder,
              },
              weekNumber: input.weekNumber,
            },
          }),
        {
          attempts: 3,
          shouldRetry: isTransientDatabaseError,
          onRetry: (attempt, err) =>
            console.warn(
              `[persist-quiz] DB read retry ${attempt} for U${input.unitOrder} W${input.weekNumber}: ${extractErrorMessage(err)}`,
            ),
        },
      );
    } catch (err) {
      const msg = `Database lookup failed: ${extractErrorMessage(err)}`;
      recordFailure(BREAKER_KEY);
      return {
        templateSlug: input.templateSlug,
        grade: input.grade,
        unitOrder: input.unitOrder,
        weekNumber: input.weekNumber,
        type: input.type,
        questionCount: 0,
        status: "error" as const,
        error: msg,
      };
    }

    if (!week) {
      // Seed issue, not infra — do not trip breaker.
      return {
        templateSlug: input.templateSlug,
        grade: input.grade,
        unitOrder: input.unitOrder,
        weekNumber: input.weekNumber,
        type: input.type,
        questionCount: 0,
        status: "error" as const,
        error: `Week not found: unit ${input.unitOrder}, week ${input.weekNumber}`,
      };
    }

    // ── Determine next version number (scoped by grade) ───────────
    const model =
      input.type === "quiz"
        ? prisma.curriculumQuiz
        : prisma.curriculumTest;

    const maxVersion = await (model.aggregate as unknown as (args: unknown) => Promise<{ _max: { version: number | null } }>)({
      where: { weekId: week.id, grade: input.grade },
      _max: { version: true },
    });

    const nextVersion = (maxVersion._max.version ?? 0) + 1;
    const title =
      input.type === "quiz"
        ? `Week ${input.weekNumber} Quiz — ${input.weekTitle}`
        : `Unit ${input.unitOrder} Test — ${input.unitName}`;

    // ── Write JSON artifact to filesystem ───────────────────────
    const subDir = input.type === "quiz" ? "quizzes" : "tests";
    const fileName =
      input.type === "quiz"
        ? `unit-${input.unitOrder}-week-${input.weekNumber}-quiz.json`
        : `unit-${input.unitOrder}-test.json`;

    // Disk layout: generated/{family}/grade-{G}/{D}-days[-idd]/{quizzes|tests}/v{quizVersion}/
    // Outer v{N}/ (lesson-generation batch) dropped — CurriculumDoc CRDT
    // tracks lesson edits. Inner v{N}/ kept — `CurriculumQuiz.version`
    // is an explicit content-team concept (multiple quiz variants per
    // question pool) and the disk mirror reflects that.
    const artifactDir = path.join(
      generatedContentDir(input.familySlug, input.grade, input.daysPerWeek, input.iddMode),
      subDir,
      `v${nextVersion}`,
    );

    try {
      await retryWithBackoff(
        async () => {
          if (!fs.existsSync(artifactDir)) {
            fs.mkdirSync(artifactDir, { recursive: true });
          }

          const artifact = {
            metadata: {
              templateSlug: input.templateSlug,
              grade: input.grade,
              version: input.version,
              quizVersion: nextVersion,
              unitOrder: input.unitOrder,
              weekNumber: input.weekNumber,
              type: input.type,
              title,
              unitName: input.unitName,
              weekTitle: input.weekTitle,
            },
            questions: input.questions,
          };

          fs.writeFileSync(
            path.join(artifactDir, fileName),
            JSON.stringify(artifact, null, 2),
            "utf-8",
          );
        },
        {
          attempts: 3,
          shouldRetry: isTransientFilesystemError,
          onRetry: (attempt, err) =>
            console.warn(
              `[persist-quiz] FS retry ${attempt} for U${input.unitOrder} W${input.weekNumber}: ${extractErrorMessage(err)}`,
            ),
        },
      );
    } catch (err) {
      const reason = extractErrorMessage(err);
      recordFailure(BREAKER_KEY);
      return {
        templateSlug: input.templateSlug,
        grade: input.grade,
        unitOrder: input.unitOrder,
        weekNumber: input.weekNumber,
        type: input.type,
        questionCount: 0,
        status: "error" as const,
        error: `Failed to write ${input.type} artifact for U${input.unitOrder} W${input.weekNumber}: ${reason}`,
      };
    }

    // ── Persist to database (version-aware, atomic) ──────────────
    try {
      await retryWithBackoff(
        () =>
          prisma.$transaction(async (tx) => {
            if (input.type === "quiz") {
              await tx.curriculumQuiz.updateMany({
                where: { weekId: week!.id, grade: input.grade },
                data: { isDefault: false },
              });

              const quiz = await tx.curriculumQuiz.create({
                data: {
                  weekId: week!.id,
                  grade: input.grade,
                  title,
                  version: nextVersion,
                  isDefault: true,
                },
              });

              await tx.curriculumQuestion.createMany({
                data: input.questions.map((q, i) => ({
                  quizId: quiz.id,
                  questionText: q.questionText,
                  options: q.options as unknown as Prisma.InputJsonValue,
                  explanation: q.explanation ?? null,
                  order: i + 1,
                  teksCode: q.teksCode ?? null,
                  imageUrl: q.image?.url ?? null,
                  imageDescription: q.image?.description ?? null,
                })),
              });
            } else {
              await tx.curriculumTest.updateMany({
                where: { weekId: week!.id, grade: input.grade },
                data: { isDefault: false },
              });

              const timeLimitMinutes = input.iddMode
                ? Math.ceil(input.questions.length * 3) + 5
                : Math.ceil(input.questions.length * 2) + 5;

              const test = await tx.curriculumTest.create({
                data: {
                  weekId: week!.id,
                  grade: input.grade,
                  title,
                  version: nextVersion,
                  isDefault: true,
                  questionCount: input.questions.length,
                  timeLimitMinutes,
                },
              });

              await tx.curriculumQuestion.createMany({
                data: input.questions.map((q, i) => ({
                  testId: test.id,
                  questionText: q.questionText,
                  options: q.options as unknown as Prisma.InputJsonValue,
                  explanation: q.explanation ?? null,
                  order: i + 1,
                  teksCode: q.teksCode ?? null,
                  imageUrl: q.image?.url ?? null,
                  imageDescription: q.image?.description ?? null,
                })),
              });
            }
          }),
        {
          attempts: 3,
          shouldRetry: isTransientDatabaseError,
          onRetry: (attempt, err) =>
            console.warn(
              `[persist-quiz] DB write retry ${attempt} for U${input.unitOrder} W${input.weekNumber}: ${extractErrorMessage(err)}`,
            ),
        },
      );
    } catch (err) {
      const reason = extractErrorMessage(err);
      recordFailure(BREAKER_KEY);
      return {
        templateSlug: input.templateSlug,
        grade: input.grade,
        unitOrder: input.unitOrder,
        weekNumber: input.weekNumber,
        type: input.type,
        questionCount: 0,
        status: "error" as const,
        error: `Database write failed for ${input.type} U${input.unitOrder} W${input.weekNumber}: ${reason}`,
      };
    }

    // Only reset the breaker after *full* persist success (artifact
    // write AND database transaction both committed). Partial success —
    // e.g. artifact written but DB failed — intentionally does NOT call
    // this, because the infra is still sick and the breaker should keep
    // counting toward open.
    recordSuccess(BREAKER_KEY);

    return {
      templateSlug: input.templateSlug,
      grade: input.grade,
      unitOrder: input.unitOrder,
      weekNumber: input.weekNumber,
      type: input.type,
      questionCount: input.questions.length,
      status: "generated" as const,
      error: null,
    };
  },
});

// ─── Compose workflow ───────────────────────────────────────────

export const curriculumQuizWorkflow = createWorkflow({
  id: CURRICULUM_QUIZ_WORKFLOW_ID,
  inputSchema: quizInputSchema,
  outputSchema: quizResultSchema,
  retryConfig: { attempts: 3, delay: 1000 },
})
  .then(generateQuestionsStep)
  .then(generateQuizImagesStep)
  .then(persistQuestionsStep)
  .commit();
