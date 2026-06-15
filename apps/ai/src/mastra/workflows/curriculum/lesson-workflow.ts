import { z } from "zod";
import { Pinecone } from "@pinecone-database/pinecone";
import OpenAI from "openai";
import { init } from "@mastra/inngest";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";
import { inngest } from "../../inngest";
import {
  CURRICULUM_LESSON_WORKFLOW_ID,
  GENERATE_AND_VALIDATE_STEP_ID,
  GENERATE_LESSON_IMAGES_STEP_ID,
  CONVERT_TO_PLATE_STEP_ID,
  PERSIST_LESSON_STEP_ID,
} from "./constants";
import {
  lessonGenerationInputSchema,
  lessonWithMarkdownSchema,
  lessonWithPlateJsonSchema,
  lessonWorkflowResultSchema,
} from "./schemas";
import { writeCurriculumEvent } from "./streaming";
import { createCurriculumLessonWriterAgent } from "../../agents/curriculum";
import {
  buildLessonSystemPrompt,
  buildLessonUserPrompt,
} from "../../lib/curriculum/lesson-prompt";
import { convertMarkdownToPlateJson } from "../../lib/curriculum/convert-markdown";
import {
  writeLessonArtifact,
  collectMediaEmbedNodes,
} from "../../lib/curriculum/persist-artifact";
import {
  parseVideoDirectives,
  tokenizeMarkdown as tokenizeVideoMarkdown,
  stitchVideos,
} from "../../lib/curriculum/youtube/directives";
import { searchList, videosList } from "../../lib/curriculum/youtube/search";
import { selectVideo } from "../../lib/curriculum/youtube/selector";
import { readCache, writeCache } from "../../lib/curriculum/youtube/cache";
import { buildVideoReplacement } from "../../lib/curriculum/youtube/plate";
import { LESSON_WRITER_MODEL } from "../../lib/curriculum/constants";
import {
  parseImageDirectives,
  tokenizeMarkdown,
  stitchImages,
  renderImageMarkdown,
  type ImageStitchResult,
} from "../../lib/curriculum/image-directives";
import {
  extractErrorMessage,
  retryWithBackoff,
  isTransientDatabaseError,
  isTransientFilesystemError,
} from "../../lib/curriculum/error-utils";
import {
  generateImage,
  CURRICULUM_IMAGE_PRESETS,
  type CurriculumImageType,
} from "../../lib/image-generation";
import type { LessonGenerationInput } from "../../lib/curriculum/types";
import {
  appendPlateUpdate,
  createDocWithInitialPlate,
} from "@thorneai/db";
import { validatePlateTree } from "@thorneai/plate-validator";

// Step ID for the video-stitching step. Not yet exported from
// `./constants` because the consumer set is small; declared after the
// import block so `eslint-plugin-import/first` stays happy.
const GENERATE_LESSON_VIDEOS_STEP_ID = "generate-lesson-videos";

const { createWorkflow, createStep } = init(inngest);

// Error carrier: every intermediate step schema gains `_error` so a step
// can short-circuit downstream work without throwing. `.foreach()` in
// Mastra/Inngest bails the whole batch on a single throw — graceful
// per-lesson error plumbing keeps sibling lessons alive.
const lessonStepWithMarkdownSchema = lessonWithMarkdownSchema.extend({
  _error: z.string().nullable().default(null),
});
const lessonStepWithPlateJsonSchema = lessonWithPlateJsonSchema.extend({
  _error: z.string().nullable().default(null),
});

type LessonStepWithMarkdown = z.infer<typeof lessonStepWithMarkdownSchema>;
type LessonStepWithPlateJson = z.infer<typeof lessonStepWithPlateJsonSchema>;

function lessonMeta(input: LessonGenerationInput) {
  return {
    templateSlug: input.templateSlug,
    unit: input.unitOrder,
    week: input.weekNumber,
    lesson: input.lessonOrder,
    title: input.title,
  };
}

function lessonSessionId(input: LessonGenerationInput): string {
  return `${input.templateSlug}/grade-${input.grade}/v${input.version}/u${input.unitOrder}-w${input.weekNumber}-l${input.lessonOrder}`;
}

// ---- Step 0: Query TEKS RAG context (optional, non-fatal) ----
const queryTeksContextStep = createStep({
  id: "query-teks-context",
  inputSchema: lessonGenerationInputSchema,
  outputSchema: lessonGenerationInputSchema,
  execute: async ({ inputData }) => {
    try {
      const apiKey = process.env.PINECONE_API_KEY;
      const indexName =
        process.env.PINECONE_TEKS_INDEX_NAME || "teks-standards";

      if (!apiKey) return { ...inputData };

      const openai = new OpenAI();
      const pc = new Pinecone({ apiKey });
      const index = pc.index(indexName);

      const query = `${inputData.topic} ${inputData.teksCode} ${inputData.teksObjective}`;
      const embResponse = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: query,
      });

      const results = await index.query({
        vector: embResponse.data[0].embedding,
        topK: 3,
        includeMetadata: true,
      });

      const teksContext = (results.matches ?? [])
        .map((m) => {
          const code = (m.metadata?.code as string) ?? "";
          const desc = (m.metadata?.statement as string) ?? "";
          const obj = (m.metadata?.domain as string) ?? "";
          return `${code}: ${desc}\nObjective: ${obj}`;
        })
        .join("\n\n");

      return { ...inputData, teksContext: teksContext || undefined };
    } catch (err) {
      // RAG failure is non-fatal — lesson generates without extra context.
      console.warn(
        `[query-teks-context] Skipping TEKS RAG for "${inputData.title}" — ${extractErrorMessage(err)}`,
      );
      return { ...inputData };
    }
  },
});

// ---- Step 1: Generate lesson markdown (single-shot, no validation) ----
//
// Curriculum is hand-edited by writers downstream — the workflow is a
// "first-draft generator," not a quality gate. We do ONE agent call,
// persist whatever comes back, and let the writers fix anything off.
// Section/word-count/activity-step rules live in the system prompt as
// suggestions; we don't enforce them here. No retry loop, no validator,
// no circuit breaker — those caused entire batches to be dropped on
// minor structural drift and burned credits on regen.
const generateAndValidateStep = createStep({
  id: GENERATE_AND_VALIDATE_STEP_ID,
  inputSchema: lessonGenerationInputSchema,
  outputSchema: lessonStepWithMarkdownSchema,
  execute: async ({ inputData, writer }): Promise<LessonStepWithMarkdown> => {
    const input = inputData as LessonGenerationInput;
    const meta = lessonMeta(input);

    const userPrompt = buildLessonUserPrompt(input);
    const systemPrompt = buildLessonSystemPrompt(input.grade, input.iddMode);

    // Agent runs with NO image tool — images are generated in a
    // dedicated downstream step from `<!-- IMAGE: ... -->` directives the
    // agent writes inline. Decoupling keeps the agent's tool loop short
    // (no minutes-long fal.ai calls inside the agent.generate() timeout
    // window) and lets image failures degrade gracefully instead of
    // propagating as agent errors.
    const agent = createCurriculumLessonWriterAgent();

    await writeCurriculumEvent(writer, {
      type: "curriculum_lesson_status",
      ...meta,
      status: "generating",
      message: `Generating Grade ${input.grade} lesson content...`,
    });

    try {
      // Wrap the Mastra agent.generate in our own gen_ai-semconv span so
      // LLMCostSpanProcessor records cost. Mastra 1.8 doesn't forward
      // experimental_telemetry, so this is the path that actually emits.
      // See agent-runner.ts for the same pattern.
      // Derive provider from the model string (e.g. "anthropic/claude-sonnet-4-6"
      // → "anthropic"). Defaults to anthropic since LESSON_WRITER_MODEL now
      // defaults to claude-sonnet-4-6.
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
          model: "unknown", // overridden post-call from response.modelId
          operation: "chat",
          tenantId: "unknown", // batch run, no per-tenant context
          promptTemplate: "curriculum-lesson-writer-v1",
          sourceModule: SOURCE_MODULES.CURRICULUM_LESSON,
          sourceType: "curriculum_lesson",
          sourceId: `${input.templateSlug}/grade-${input.grade}/v${input.version}/u${input.unitOrder}-w${input.weekNumber}-l${input.lessonOrder}`,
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
      const rawMarkdown = (wrapped.text ?? "").trim();
      return { ...input, rawMarkdown, _error: null };
    } catch (err) {
      // Agent call itself failed (rate limit, 5xx, network). Return an
      // error carrier so downstream steps short-circuit per-lesson —
      // sibling lessons in the same batch keep running.
      // `extractErrorMessage` unwraps the opaque `{"stepId":"..."}`
      // shell Inngest wraps inner errors in.
      const errorMsg = `Agent call failed: ${extractErrorMessage(err)}`;
      await writeCurriculumEvent(writer, {
        type: "curriculum_lesson_status",
        ...meta,
        status: "error",
        message: errorMsg,
      });
      return { ...input, rawMarkdown: "", _error: errorMsg };
    }
  },
});

// ---- Step 2: Generate lesson images from inline directives ----
//
// Parses `<!-- IMAGE: query="..." type="..." alt="..." -->` lines the
// agent wrote in its markdown output, runs `generateImage` for each in
// parallel (the pipeline's internal limiter caps concurrent fal.ai
// calls), and stitches `![alt](url)` back in. Individual image
// failures become empty strings — the lesson text still ships.
const generateLessonImagesStep = createStep({
  id: GENERATE_LESSON_IMAGES_STEP_ID,
  inputSchema: lessonStepWithMarkdownSchema,
  outputSchema: lessonStepWithMarkdownSchema,
  execute: async ({ inputData, writer }): Promise<LessonStepWithMarkdown> => {
    if (inputData._error) return inputData;

    const input = inputData as unknown as LessonGenerationInput;
    const meta = lessonMeta(input);

    const directives = parseImageDirectives(inputData.rawMarkdown);
    if (directives.length === 0) {
      return { ...inputData, _error: null };
    }

    await writeCurriculumEvent(writer, {
      type: "curriculum_lesson_status",
      ...meta,
      status: "generating_images",
      message: `Generating ${directives.length} image${directives.length === 1 ? "" : "s"}...`,
    });

    const tokenized = tokenizeMarkdown(inputData.rawMarkdown, directives);
    const sessionId = lessonSessionId(input);
    const validPresetKeys = Object.keys(
      CURRICULUM_IMAGE_PRESETS,
    ) as CurriculumImageType[];

    const results: ImageStitchResult[] = await Promise.all(
      directives.map(async (d) => {
        try {
          const presetKey: CurriculumImageType = validPresetKeys.includes(
            d.imageType,
          )
            ? d.imageType
            : "default";

          const result = await generateImage(d.query, {
            feature: "curriculum",
            presetKey,
            title: input.title,
            goal: input.objective,
            sessionId,
          });
          const url = result.images[0]?.url;
          return {
            token: d.token,
            markdown: url ? renderImageMarkdown(d.altText, url) : null,
          };
        } catch (err) {
          // generateImage is engineered not to throw, but belt-and-
          // suspenders: if something exotic bubbles up we drop the image
          // (empty replacement) rather than failing the lesson.
          console.warn(
            `[generate-lesson-images] Directive failed for "${d.query.slice(0, 60)}": ${extractErrorMessage(err)}`,
          );
          return { token: d.token, markdown: null };
        }
      }),
    );

    const successful = results.filter((r) => r.markdown !== null).length;
    const stitched = stitchImages(tokenized, results);

    await writeCurriculumEvent(writer, {
      type: "curriculum_lesson_status",
      ...meta,
      status: "generating_images",
      message: `Generated ${successful}/${directives.length} images.`,
    });

    return { ...inputData, rawMarkdown: stitched, _error: null };
  },
});

// ---- Step 2.5: Resolve <!-- VIDEO: ... --> directives ----
//
// Parses inline `<!-- VIDEO: query="..." reflection="..." -->` markers
// the agent emitted, resolves each to a real YouTube video via the
// search → selector pipeline (or the cache), and rewrites the directive
// line into a `MEDIA_EMBED` marker + paired reflection `activity-step`.
// Errors degrade silently: a failed lookup drops the directive line
// (empty replacement), and the lesson ships with text-only content.
const generateLessonVideosStep = createStep({
  id: GENERATE_LESSON_VIDEOS_STEP_ID,
  inputSchema: lessonStepWithMarkdownSchema,
  outputSchema: lessonStepWithMarkdownSchema,
  execute: async ({ inputData, writer }): Promise<LessonStepWithMarkdown> => {
    if (inputData._error) return inputData;
    const input = inputData as unknown as LessonGenerationInput;
    const meta = lessonMeta(input);

    const directives = parseVideoDirectives(inputData.rawMarkdown);
    if (directives.length === 0) {
      return { ...inputData, videoDurationMinutes: 0, _error: null };
    }

    // Reflection step numbers must NOT collide with any LLM-authored
    // `step=N` on existing `:::activity-step{step=N ...}` blocks — the
    // web's `stepKey = plate-step-${stepNumber}` is shared between them,
    // and a collision shows up as two tabs writing to the same journal
    // slot (silent data loss).
    //
    // Scan the source markdown for the highest authored `step=N` and
    // start the synthetic reflection numbering one above it. Falls back
    // to the historical default of 99 when no authored steps exist.
    const authoredStepMax = (() => {
      const re = /:::activity-step\{[^}]*\bstep=(\d+)/g;
      let max = -1;
      for (const m of inputData.rawMarkdown.matchAll(re)) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > max) max = n;
      }
      return max;
    })();
    const reflectionBase = Math.max(99, authoredStepMax + 1);

    await writeCurriculumEvent(writer, {
      type: "curriculum_lesson_status",
      ...meta,
      status: "generating_videos",
      message: `Resolving ${directives.length} video directive${directives.length === 1 ? "" : "s"}...`,
    });

    let videoDurationTotalSec = 0;
    const replacements = await Promise.all(
      directives.map(async (d, idx) => {
        try {
          const cached = await readCache({
            query: d.query,
            grade: input.grade,
            iddMode: input.iddMode,
          });
          let videoMeta;
          if (cached) {
            videoMeta = {
              videoId: cached.videoId,
              title: cached.title,
              channelId: cached.channelId,
              channelName: cached.channelName,
              durationSec: cached.durationSec,
              hasCaptions: cached.hasCaptions,
              embeddable: true,
              contentRating: {},
              viewCount: 0,
              likeCount: 0,
              publishedAt: cached.pickedAt.toISOString(),
            };
          } else {
            const search = await searchList(d.query);
            const details = await videosList(search.map((s) => s.videoId));
            const result = selectVideo({
              candidates: details,
              iddMode: input.iddMode,
              grade: input.grade,
              maxDurationMin: d.maxDurationMin,
            });
            if (!result.picked) {
              console.warn(
                `[generate-lesson-videos] no survivors for "${d.query}"`,
                result.reasons.slice(0, 5),
              );
              return { token: d.token, replacement: null };
            }
            videoMeta = result.picked;
            await writeCache({
              query: d.query,
              grade: input.grade,
              iddMode: input.iddMode,
              video: result.picked,
            });
          }
          videoDurationTotalSec += videoMeta.durationSec;
          const built = buildVideoReplacement({
            video: videoMeta,
            reflection: d.reflection,
            // Synthetic reflection step numbers start one above the max
            // authored `step=N` in the source markdown so they cannot
            // collide with the LLM's own `:::activity-step` blocks.
            // See `reflectionBase` calculation above.
            reflectionStepNumber: reflectionBase + idx,
          });
          return { token: d.token, replacement: built.markdown };
        } catch (err) {
          console.warn(
            `[generate-lesson-videos] directive failed for "${d.query.slice(0, 60)}": ${extractErrorMessage(err)}`,
          );
          return { token: d.token, replacement: null };
        }
      }),
    );

    const tokenized = tokenizeVideoMarkdown(inputData.rawMarkdown, directives);
    const stitched = stitchVideos(tokenized, replacements);

    return {
      ...inputData,
      rawMarkdown: stitched,
      videoDurationMinutes: Math.round(videoDurationTotalSec / 60),
      _error: null,
    };
  },
});

// ---- Step 3: Convert markdown to Plate JSON (no throws) ----
const convertToPlateJsonStep = createStep({
  id: CONVERT_TO_PLATE_STEP_ID,
  inputSchema: lessonStepWithMarkdownSchema,
  outputSchema: lessonStepWithPlateJsonSchema,
  execute: async ({ inputData, writer }): Promise<LessonStepWithPlateJson> => {
    if (inputData._error) {
      return { ...inputData, instructionContent: [], _error: inputData._error };
    }

    const input = inputData as unknown as LessonGenerationInput;
    const meta = lessonMeta(input);

    await writeCurriculumEvent(writer, {
      type: "curriculum_lesson_status",
      ...meta,
      status: "converting",
      message: "Converting markdown to Plate.js JSON...",
    });

    try {
      const instructionContent = convertMarkdownToPlateJson(
        inputData.rawMarkdown,
      );

      const validation = validatePlateTree(instructionContent);
      if (!validation.ok) {
        const enforcing = process.env.PLATE_VALIDATOR_ENFORCING !== "off";
        const context = {
          templateSlug: inputData.templateSlug,
          grade: inputData.grade,
          unit: inputData.unitOrder,
          week: inputData.weekNumber,
          lesson: inputData.lessonOrder,
          errorCount: validation.errors.length,
          firstErrors: validation.errors.slice(0, 5),
        };
        if (enforcing) {
          throw new Error(
            `[plate-validator] convert-to-plate produced invalid tree: ${JSON.stringify(context)}`,
          );
        }
        console.warn(
          "[plate-validator:shadow] convert-to-plate produced invalid tree",
          context,
        );
      }

      return { ...inputData, instructionContent, _error: null };
    } catch (err) {
      const msg = `Markdown conversion failed: ${extractErrorMessage(err)}`;
      await writeCurriculumEvent(writer, {
        type: "curriculum_lesson_status",
        ...meta,
        status: "error",
        message: msg,
      });
      return { ...inputData, instructionContent: [], _error: msg };
    }
  },
});

// ---- Step 4: Persist to file + DB (no throws, retries transient failures) ----
const persistLessonStep = createStep({
  id: PERSIST_LESSON_STEP_ID,
  inputSchema: lessonStepWithPlateJsonSchema,
  outputSchema: lessonWorkflowResultSchema,
  execute: async ({ inputData, writer }) => {
    const startMs = Date.now();
    const input = inputData as unknown as LessonGenerationInput;
    const meta = lessonMeta(input);

    // Upstream error short-circuit. Breaker already recorded the failure
    // at the original step; don't double-count here.
    if (inputData._error) {
      return {
        unitOrder: input.unitOrder,
        weekNumber: input.weekNumber,
        lessonOrder: input.lessonOrder,
        title: input.title,
        status: "error" as const,
        filePath: null,
        error: inputData._error,
        durationMs: Date.now() - startMs,
      };
    }

    await writeCurriculumEvent(writer, {
      type: "curriculum_lesson_status",
      ...meta,
      status: "persisting",
      message: "Writing artifact and updating database...",
    });

    // 1. Write JSON artifact to disk — retry transient FS races
    //    (EBUSY/EAGAIN/EMFILE) only.
    let filePath: string;
    try {
      filePath = await retryWithBackoff(
        async () =>
          writeLessonArtifact(
            input,
            inputData.instructionContent,
            inputData.videoDurationMinutes ?? 0,
          ),
        {
          attempts: 3,
          shouldRetry: isTransientFilesystemError,
          onRetry: (attempt, err) =>
            console.warn(
              `[persist] FS retry ${attempt} for "${input.title}": ${extractErrorMessage(err)}`,
            ),
        },
      );
    } catch (err) {
      const msg = `Failed to write lesson artifact: ${extractErrorMessage(err)}`;
      await writeCurriculumEvent(writer, {
        type: "curriculum_lesson_status",
        ...meta,
        status: "error",
        message: msg,
      });
      return {
        unitOrder: input.unitOrder,
        weekNumber: input.weekNumber,
        lessonOrder: input.lessonOrder,
        title: input.title,
        status: "error" as const,
        filePath: null,
        error: msg,
        durationMs: Date.now() - startMs,
      };
    }

    // 2. Find the curriculum week — retry transient DB errors
    //    (connection drops, deadlocks) only.
    const { prisma } = await import("@thorneai/db");

    let week: Awaited<ReturnType<typeof prisma.curriculumWeek.findFirst>>;
    try {
      week = await retryWithBackoff(
        () =>
          // Look up the template by its natural key `(familySlug, daysPerWeek,
          // iddMode)` — the schema enforces uniqueness on that tuple
          // (`@@unique([familySlug, daysPerWeek, iddMode])`). Using these
          // three fields instead of `slug` makes the workflow forgive a wrong
          // `templateSlug` input (e.g. a caller that passes the family slug
          // `4-weeks-pilot` when the actual template is
          // `4-weeks-pilot-5-days`). The `slug` field is now informational
          // metadata flowing through the workflow but no longer a join key.
          prisma.curriculumWeek.findFirst({
            where: {
              unit: {
                template: {
                  familySlug: input.familySlug,
                  daysPerWeek: input.daysPerWeek,
                  iddMode: input.iddMode,
                },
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
              `[persist] DB read retry ${attempt} for "${input.title}": ${extractErrorMessage(err)}`,
            ),
        },
      );
    } catch (err) {
      const msg = `Database lookup failed: ${extractErrorMessage(err)}`;
      await writeCurriculumEvent(writer, {
        type: "curriculum_lesson_status",
        ...meta,
        status: "error",
        message: msg,
      });
      return {
        unitOrder: input.unitOrder,
        weekNumber: input.weekNumber,
        lessonOrder: input.lessonOrder,
        title: input.title,
        status: "error" as const,
        filePath,
        error: msg,
        durationMs: Date.now() - startMs,
      };
    }

    if (!week) {
      // Artifact is on disk but can't link in the DB. Surface as a
      // soft error (not breaker-tripping — this is a seed issue, not infra).
      const durationMs = Date.now() - startMs;
      await writeCurriculumEvent(writer, {
        type: "curriculum_lesson_status",
        ...meta,
        status: "warning",
        message: `Lesson generated but not saved to database — week U${input.unitOrder} W${input.weekNumber} not found. Run template seed first.`,
        durationMs,
      });
      return {
        unitOrder: input.unitOrder,
        weekNumber: input.weekNumber,
        lessonOrder: input.lessonOrder,
        title: input.title,
        status: "error" as const,
        filePath,
        error: `Week not found in database (U${input.unitOrder} W${input.weekNumber}). Seed the template hierarchy first.`,
        durationMs,
      };
    }

    // 3. Archive siblings (on force) + upsert — retry transient DB
    //    errors only (non-transient errors like constraint violations
    //    should surface immediately).
    try {
      const lessonRow = await retryWithBackoff(
        async () => {
          const grade = input.grade;
          const version = input.version;

          // Bulk force-regen retired: per-doc edits run through the
          // CurriculumDoc CRDT, and the per-lesson regen-branch flow
          // (Layer 3) handles any "I want to redraft this one from
          // scratch" cases without touching the CurriculumLesson row.

          return await prisma.curriculumLesson.upsert({
            where: {
              weekId_order_grade_version: {
                weekId: week!.id,
                order: input.lessonOrder,
                grade,
                version,
              },
            },
            create: {
              weekId: week!.id,
              title: input.title,
              objective: input.objective,
              order: input.lessonOrder,
              grade,
              version,
              reflectionPrompt: input.reflectionPrompt,
              durationMinutes: input.durationMinutes,
              videoDurationMinutes: inputData.videoDurationMinutes ?? 0,
              vocabulary: input.vocabulary,
              teksCode: input.teksCode,
              teksObjective: input.teksObjective,
            },
            update: {
              archivedAt: null,
              title: input.title,
              objective: input.objective,
              reflectionPrompt: input.reflectionPrompt,
              videoDurationMinutes: inputData.videoDurationMinutes ?? 0,
              vocabulary: input.vocabulary,
              teksCode: input.teksCode,
              teksObjective: input.teksObjective,
            },
          });
        },
        {
          attempts: 3,
          shouldRetry: isTransientDatabaseError,
          onRetry: (attempt, err) =>
            console.warn(
              `[persist] DB write retry ${attempt} for "${input.title}": ${extractErrorMessage(err)}`,
            ),
        },
      );

      // Write the lesson Plate tree to the CurriculumDoc (sole source of
      // truth after Plan 6). Create the MASTER doc once; on subsequent
      // regenerations, append a SYSTEM update carrying the new tree.
      let docIdForVideoBlocks: string | null = null;
      try {
        const existing = await prisma.curriculumLesson.findUnique({
          where: { id: lessonRow.id },
          select: { docId: true },
        });
        if (!existing?.docId) {
          const doc = await createDocWithInitialPlate({
            scope: "MASTER",
            targetType: "lesson",
            targetId: lessonRow.id,
            authorId: "system",
            plate: inputData.instructionContent as unknown[],
          });
          await prisma.curriculumLesson.update({
            where: { id: lessonRow.id },
            data: { docId: doc.id },
          });
          docIdForVideoBlocks = doc.id;
        } else {
          await appendPlateUpdate({
            docId: existing.docId,
            plate: inputData.instructionContent as unknown[],
            kind: "SYSTEM",
            authorId: "system",
            summary: "regenerate",
          });
          docIdForVideoBlocks = existing.docId;
        }
      } catch (err) {
        // Doc write MUST NOT break generation — lesson row already persisted.
        console.warn("[curriculum-doc] failed to write doc for lesson", {
          lessonId: lessonRow.id,
          err: err instanceof Error ? err.message : String(err),
        });
      }

      // Mirror media_embed Plate nodes into LessonVideoBlock rows. This
      // lets the player UI and dead-link sweeper query video metadata
      // without re-walking the Plate doc. Failures here are non-fatal —
      // the Plate tree is the source of truth.
      if (docIdForVideoBlocks) {
        const mediaEmbeds = collectMediaEmbedNodes(inputData.instructionContent);
        for (const node of mediaEmbeds) {
          try {
            await prisma.lessonVideoBlock.upsert({
              where: {
                docId_plateNodeId: {
                  docId: docIdForVideoBlocks,
                  plateNodeId: node.data.plateNodeId,
                },
              },
              create: {
                lessonId: lessonRow.id,
                docId: docIdForVideoBlocks,
                plateNodeId: node.data.plateNodeId,
                videoId: node.videoId,
                title: node.title,
                // `channelId` now rides the MEDIA_EMBED marker end-to-end
                // (Task 11 follow-up). Fallback to empty string for any
                // pre-existing artifacts whose marker pre-dates the
                // attribute so the NOT NULL column accepts the insert.
                channelId: node.channelId,
                channelName: node.channelName,
                durationSec: node.durationSec,
                pickedBy: "auto:v1",
              },
              update: {
                videoId: node.videoId,
                title: node.title,
                channelId: node.channelId,
                channelName: node.channelName,
                durationSec: node.durationSec,
              },
            });
          } catch (err) {
            console.warn("[lesson-video-block] upsert failed", {
              lessonId: lessonRow.id,
              plateNodeId: node.data.plateNodeId,
              err: err instanceof Error ? err.message : String(err),
            });
          }
        }
      }
    } catch (err) {
      const msg = `Database write failed: ${extractErrorMessage(err)}`;
      await writeCurriculumEvent(writer, {
        type: "curriculum_lesson_status",
        ...meta,
        status: "error",
        message: msg,
      });
      return {
        unitOrder: input.unitOrder,
        weekNumber: input.weekNumber,
        lessonOrder: input.lessonOrder,
        title: input.title,
        status: "error" as const,
        filePath,
        error: msg,
        durationMs: Date.now() - startMs,
      };
    }


    const durationMs = Date.now() - startMs;
    await writeCurriculumEvent(writer, {
      type: "curriculum_lesson_status",
      ...meta,
      status: "complete",
      message: "Generated successfully",
      durationMs,
    });

    return {
      unitOrder: input.unitOrder,
      weekNumber: input.weekNumber,
      lessonOrder: input.lessonOrder,
      title: input.title,
      status: "generated" as const,
      filePath,
      error: null,
      durationMs,
    };
  },
});

// ---- Compose the lesson sub-workflow ----
export const curriculumLessonWorkflow = createWorkflow({
  id: CURRICULUM_LESSON_WORKFLOW_ID,
  inputSchema: lessonGenerationInputSchema,
  outputSchema: lessonWorkflowResultSchema,
  retryConfig: { attempts: 3, delay: 1000 },
})
  .then(queryTeksContextStep)
  .then(generateAndValidateStep)
  .then(generateLessonImagesStep)
  .then(generateLessonVideosStep)
  .then(convertToPlateJsonStep)
  .then(persistLessonStep)
  .commit();

export { CURRICULUM_LESSON_WORKFLOW_ID };
