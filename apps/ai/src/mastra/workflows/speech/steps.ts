import { init } from "@mastra/inngest";
import { z } from "zod";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Prisma, prisma } from "@thorneai/db";

import { inngest } from "../../inngest";
import { speechWorkflowLogger } from "../../logger";
import { consumeCredits } from "../../lib/credits/billing";
import {
  speechWorkflowInputSchema,
  featuresPayloadSchema,
  coachReportSchema,
  structureResponseSchema,
  pronunciationErrorSchema,
  type CoachReport,
  type StructureResponse,
  type PronunciationError,
} from "./schemas";
import {
  writeSpeechProgress,
  writeSpeechSectionComplete,
  writeSpeechFinalResult,
  writeSpeechError,
} from "./streaming";
import { runCoach } from "./coach";
import { runStructure } from "./structure";
import { buildEnhancedScorecard, overallScore } from "./scorecard";

const { createStep } = init(inngest);

const EXTRACT_FEATURES_STEP_ID = "extract-features";

// ---------------------------------------------------------------------------
// R2 helpers
// ---------------------------------------------------------------------------

let _r2: S3Client | null = null;

function getR2(): S3Client {
  if (_r2) return _r2;
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("R2 credentials not configured (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)");
  }
  _r2 = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  return _r2;
}

async function downloadR2Object(key: string): Promise<Buffer> {
  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) throw new Error("R2_BUCKET_NAME is not set");
  const res = await getR2().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!res.Body) throw new Error(`R2 object not found: ${key}`);
  const bytes = await res.Body.transformToByteArray();
  return Buffer.from(bytes);
}

// ---------------------------------------------------------------------------
// Pronunciation assessment from Deepgram word confidence scores
// ---------------------------------------------------------------------------

function extractPronunciationErrors(
  words: Array<{ word: string; start: number; end: number; confidence?: number | null }>,
  threshold = 0.85,
): PronunciationError[] {
  const scored = words.filter((w) => typeof w.confidence === "number");

  return scored
    .filter((w) => (w.confidence as number) < threshold)
    .map((w) => ({ word: w.word, start: w.start, end: w.end, probability: w.confidence as number }))
    .sort((a, b) => a.probability - b.probability)
    .slice(0, 20);
}

// ---------------------------------------------------------------------------
// Shared intermediate schemas
// ---------------------------------------------------------------------------

export const audioStepOutputSchema = speechWorkflowInputSchema.extend({
  transcriptData: z
    .object({
      words: z.array(
        z.object({
          word: z.string(),
          start: z.number(),
          end: z.number(),
          confidence: z.number().nullable().optional(),
          punctuated_word: z.string().nullable().optional(),
        }),
      ),
      fullTranscript: z.string(),
    })
    .nullable(),
  pronunciationErrors: z.array(pronunciationErrorSchema).default([]),
});

const featuresStepOutputSchema = audioStepOutputSchema.extend({
  features: featuresPayloadSchema,
});

const llmStepInputSchema = featuresStepOutputSchema;

const coachResultSchema = z.object({
  coachReport: coachReportSchema,
}).nullable();

const structureResultSchema = z.object({
  structureResponse: structureResponseSchema,
}).nullable();

// ---------------------------------------------------------------------------
// Step 1: Fetch audio from R2
// ---------------------------------------------------------------------------

export const fetchAudioStep = createStep({
  id: "fetch-audio",
  retries: 3,
  inputSchema: speechWorkflowInputSchema,
  outputSchema: audioStepOutputSchema,
  execute: async ({ inputData, writer }) => {
    try {
      await writeSpeechProgress(writer, "fetching_audio", 5, "Fetching audio file…");

      // Fetch transcript JSON from R2 if we have a key
      let transcriptData: typeof audioStepOutputSchema._type["transcriptData"] = null;
      if (inputData.transcriptFileKey) {
        try {
          const transcriptBuffer = await downloadR2Object(inputData.transcriptFileKey);
          const raw = JSON.parse(transcriptBuffer.toString("utf-8")) as unknown;
          if (raw && typeof raw === "object") {
            const payload = raw as Record<string, unknown>;
            const words = normalizeWords(payload);
            const fullTranscript = extractFullTranscript(payload, words);
            transcriptData = { words, fullTranscript };
          }
        } catch (err) {
          speechWorkflowLogger.warn("fetch-audio: transcript fetch failed, proceeding without", {
            sessionId: inputData.sessionId,
            err,
          });
        }
      }

      // Fallback: load transcript from DB if no file key
      if (!transcriptData) {
        const dbSession = await prisma.speechCoachSession.findFirst({
          where: { id: inputData.sessionId },
          select: {
            transcript: true,
            speechCoachTranscripts: {
              orderBy: { version: "desc" },
              take: 1,
              select: { transcript: true, transcriptData: true },
            },
          },
        });
        const latestTranscript = dbSession?.speechCoachTranscripts?.[0];
        if (latestTranscript?.transcriptData) {
          const payload = latestTranscript.transcriptData as Record<string, unknown>;
          const words = normalizeWords(payload);
          const fullTranscript =
            latestTranscript.transcript ?? extractFullTranscript(payload, words);
          transcriptData = { words, fullTranscript };
        } else if (dbSession?.transcript) {
          transcriptData = { words: [], fullTranscript: dbSession.transcript };
        }
      }

      // Extract low-confidence words from transcript as pronunciation errors
      const pronunciationErrors = extractPronunciationErrors(transcriptData?.words ?? []);
      speechWorkflowLogger.info("fetch-audio: pronunciation errors detected", {
        sessionId: inputData.sessionId,
        count: pronunciationErrors.length,
      });

      await writeSpeechProgress(writer, "fetching_audio", 15, "Audio ready");
      return { ...inputData, transcriptData, pronunciationErrors };
    } catch (err) {
      speechWorkflowLogger.error("fetch-audio error", { err });
      await writeSpeechError(writer, err instanceof Error ? err.message : String(err));
      throw err;
    }
  },
});

// ---------------------------------------------------------------------------
// Step 2: Extract audio features via Python service
// ---------------------------------------------------------------------------

export const extractFeaturesStep = createStep({
  id: EXTRACT_FEATURES_STEP_ID,
  retries: 2,
  inputSchema: audioStepOutputSchema,
  outputSchema: featuresStepOutputSchema,
  execute: async ({ inputData, writer }) => {
    try {
      await writeSpeechProgress(writer, "extracting_features", 20, "Extracting audio features…");

      const serviceUrl =
        process.env.SERVICE_INTERNAL_URL ?? "http://localhost:8000";

      const audioBuffer = await downloadR2Object(inputData.audioFileKey);

      const form = new FormData();
      form.append(
        "audio_file",
        new Blob([audioBuffer.buffer as ArrayBuffer], { type: "audio/wav" }),
        "audio.wav",
      );

      const words = inputData.transcriptData?.words ?? [];
      if (words.length > 0) {
        form.append("words_json", JSON.stringify(words));
      }

      const res = await fetch(`${serviceUrl}/speech/features`, {
        method: "POST",
        headers: {
          "x-internal-secret": process.env.INTERNAL_SECRET ?? "",
        },
        body: form,
      });

      if (!res.ok || !res.body) {
        const body = await res.text().catch(() => "");
        throw new Error(`Speech feature extraction failed (${res.status}): ${body.slice(0, 300)}`);
      }

      // Consume SSE stream — emit UI progress as each extractor completes
      const STEP_PROGRESS: Record<string, number> = {
        opensmile: 27,
        librosa: 32,
        vad: 36,
        loudness: 39,
        parselmouth: 43,
      };

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let raw: unknown = null;
      let eventName = "";

      outer: while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            const data = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
            if (eventName === "error") {
              throw new Error(
                `Speech feature extraction service error: ${String(data.message ?? "unknown error")}`,
              );
            } else if (eventName === "progress" && typeof data.step === "string") {
              const p = STEP_PROGRESS[data.step] ?? 25;
              await writeSpeechProgress(writer, "extracting_features", p, String(data.message ?? "Extracting…"));
            } else if (eventName === "complete") {
              raw = data.result;
              break outer;
            }
          }
        }
      }

      if (!raw) {
        throw new Error("Speech feature extraction stream ended without result");
      }

      const features = featuresPayloadSchema.parse(raw);

      await writeSpeechProgress(writer, "extracting_features", 45, "Audio features extracted");

      speechWorkflowLogger.info("extract-features: done", {
        sessionId: inputData.sessionId,
        wpm: features.wpm,
        vadSegments: features.vad.length,
      });

      return { ...inputData, features };
    } catch (err) {
      speechWorkflowLogger.error("extract-features error", { err });
      await writeSpeechError(writer, err instanceof Error ? err.message : String(err));
      throw err;
    }
  },
});

// ---------------------------------------------------------------------------
// Step 3a: Coach LLM analysis
// ---------------------------------------------------------------------------

export const coachStep = createStep({
  id: "coach",
  retries: 2,
  inputSchema: llmStepInputSchema,
  outputSchema: coachResultSchema,
  execute: async ({ inputData, writer }) => {
    try {
      await writeSpeechProgress(writer, "analyzing_coach", 55, "Generating coaching feedback…");

      const rawWords = inputData.transcriptData?.words ?? [];
      const words = rawWords.map((w) => ({ ...w, confidence: w.confidence ?? undefined }));
      const fullTranscript = inputData.transcriptData?.fullTranscript ?? "";
      const preferences: Record<string, unknown> = {
        cluster: inputData.cluster,
        job_role: inputData.jobRole,
        script: inputData.script,
      };
      const pronunciationErrors = inputData.pronunciationErrors ?? [];
      const slideContent = inputData.slideContent ?? null;
      const slideTimestamps = inputData.slideTimestamps ?? null;
      const coachReport = await runCoach(fullTranscript, words, inputData.features, preferences, pronunciationErrors, slideContent, slideTimestamps);

      await writeSpeechSectionComplete(writer, {
        completedSection: "coach",
        completedSections: ["coach"],
        totalSections: 2,
        completedCount: 1,
        progress: 65,
        message: "Coaching feedback generated",
      });

      return { coachReport };
    } catch (err) {
      speechWorkflowLogger.error("coach step error", { err });
      // Don't fail the whole workflow — return null and aggregate will handle it
      return null;
    }
  },
});

// ---------------------------------------------------------------------------
// Step 3b: Structure + filler LLM analysis
// ---------------------------------------------------------------------------

export const structureStep = createStep({
  id: "structure",
  retries: 2,
  inputSchema: llmStepInputSchema,
  outputSchema: structureResultSchema,
  execute: async ({ inputData, writer }) => {
    try {
      await writeSpeechProgress(writer, "analyzing_structure", 55, "Analyzing speech structure…");

      const rawWords = inputData.transcriptData?.words ?? [];
      const words = rawWords.map((w) => ({ ...w, confidence: w.confidence ?? undefined }));
      const fullTranscript = inputData.transcriptData?.fullTranscript ?? "";

      const structureResponse = await runStructure(
        fullTranscript,
        words,
        inputData.features.long_pauses,
      );

      await writeSpeechSectionComplete(writer, {
        completedSection: "structure",
        completedSections: ["structure"],
        totalSections: 2,
        completedCount: 1,
        progress: 65,
        message: "Structure analysis complete",
      });

      return { structureResponse };
    } catch (err) {
      speechWorkflowLogger.error("structure step error", { err });
      return null;
    }
  },
});

// ---------------------------------------------------------------------------
// Step 4: Aggregate results + persist to DB
// ---------------------------------------------------------------------------

export const aggregateAndPersistStep = createStep({
  id: "aggregate-and-persist",
  retries: 3,
  inputSchema: z.object({
    coach: coachResultSchema,
    structure: structureResultSchema,
  }),
  outputSchema: z.object({
    sessionId: z.string(),
    analysisData: z.record(z.unknown()),
  }),
  execute: async ({ inputData, getInitData, getStepResult, writer }) => {
    const initData = speechWorkflowInputSchema.parse(getInitData());
    const featuresMeta = featuresStepOutputSchema.parse(getStepResult(EXTRACT_FEATURES_STEP_ID));

    const sessionId = initData.sessionId;

    try {
      await writeSpeechProgress(writer, "persisting", 85, "Saving results…");

      const coachReport: CoachReport | null = inputData.coach?.coachReport ?? null;
      const structureResponse: StructureResponse | null = inputData.structure?.structureResponse ?? null;

      const features = featuresMeta.features;

      // Merge structure and fillers into the analysis data
      const featuresWithStructure = {
        ...features,
        fillers_llm: structureResponse?.fillers ?? null,
        structure: structureResponse?.structure ?? null,
        filler_bursts: structureResponse?.fillers?.bursts ?? features.filler_bursts,
      };

      // Build metric-level enhanced scorecard (mirrors Python /sound/analyze logic)
      const words = (featuresMeta.transcriptData?.words ?? []) as Array<Record<string, unknown>>;
      const durationSeconds = features.opensmile?.duration_s ?? features.librosa?.duration_s ?? null;
      const enhancedScorecard = buildEnhancedScorecard(words, features, durationSeconds, coachReport);
      const overall = overallScore(enhancedScorecard);

      const analysisData = {
        // Top-level coach fields (backward-compat with Python service output shape)
        summary: coachReport?.summary ?? null,
        scorecard: coachReport?.scorecard ?? [],
        issues: coachReport?.issues ?? [],
        top_moments: coachReport?.top_moments ?? [],
        rewrites: coachReport?.rewrites ?? [],
        drills: coachReport?.drills ?? [],
        targets: coachReport?.targets ?? null,
        vocabulary_recommendations: coachReport?.vocabulary_recommendations ?? [],
        pronunciation_drills: coachReport?.pronunciation_drills ?? [],
        // Presentation slide coverage (null for non-presentation sessions)
        slide_coverage_score: coachReport?.slide_coverage_score ?? null,
        slide_feedback: coachReport?.slide_feedback ?? [],
        // Enhanced scorecard with grades and metric details
        enhanced_scorecard: enhancedScorecard,
        overall_score: overall,
        // Typed envelopes
        result: coachReport,
        analysisResult: featuresWithStructure,
      };

      await prisma.$transaction(async (tx) => {
        await tx.speechCoachAnalysisData.upsert({
          where: { sessionId },
          create: {
            sessionId,
            analysisData: analysisData as unknown as Prisma.InputJsonValue,
            progressStage: "completed",
            progressPercent: 100,
          },
          update: {
            analysisData: analysisData as unknown as Prisma.InputJsonValue,
            progressStage: "completed",
            progressPercent: 100,
          },
        });
        await tx.speechCoachSession.update({
          where: { id: sessionId },
          data: { started: true, endedAt: new Date() },
        });
      });

      speechWorkflowLogger.info("aggregate-and-persist: done", { sessionId });

      // Consume credits on completion
      try {
        const session = await prisma.speechCoachSession.findFirst({
          where: { id: sessionId },
          select: { userId: true, organizationId: true },
        });
        if (session) {
          await consumeCredits({
            userId: session.userId,
            organizationId: session.organizationId ?? undefined,
            feature: "speech_session",
            description: "Speech analysis completed",
            metadata: { session_id: sessionId },
            allowWhenOverdrawn: true,
          });
        }
      } catch (billingErr) {
        speechWorkflowLogger.warn("aggregate-and-persist: billing failed (non-fatal)", {
          sessionId,
          err: billingErr,
        });
      }

      return { sessionId, analysisData };
    } catch (err) {
      speechWorkflowLogger.error("aggregate-and-persist error", { err, sessionId });
      await writeSpeechError(writer, err instanceof Error ? err.message : String(err));
      throw err;
    }
  },
});

// ---------------------------------------------------------------------------
// Step 5: Emit final result event
// ---------------------------------------------------------------------------

export const persistResultStep = createStep({
  id: "persist-result",
  retries: 2,
  inputSchema: z.object({
    sessionId: z.string(),
    analysisData: z.record(z.unknown()),
  }),
  outputSchema: z.object({ sessionId: z.string() }),
  execute: async ({ inputData, writer }) => {
    await writeSpeechFinalResult(writer, inputData.analysisData, "Speech analysis completed");
    speechWorkflowLogger.info("persist-result: final event emitted", {
      sessionId: inputData.sessionId,
    });
    return { sessionId: inputData.sessionId };
  },
});

// ---------------------------------------------------------------------------
// Transcript helpers (mirrors Python service normalization)
// ---------------------------------------------------------------------------

function normalizeWords(
  payload: Record<string, unknown>,
): Array<{ word: string; start: number; end: number; confidence?: number; punctuated_word?: string }> {
  const rawWords =
    (payload.words as unknown[] | undefined) ??
    (payload.interim_words as unknown[] | undefined) ??
    [];

  if (!Array.isArray(rawWords)) return [];

  const normalized = rawWords
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((row) => {
      const text =
        (row.punctuated_word as string | undefined) ??
        (row.word as string | undefined) ??
        (row.text as string | undefined) ??
        "";
      const word = text.trim();
      if (!word) return null;

      const start = typeof row.start === "number" ? row.start : 0;
      const end = typeof row.end === "number" ? Math.max(row.end, start) : start;

      return {
        word,
        start,
        end,
        confidence: typeof row.confidence === "number" ? row.confidence : undefined,
        punctuated_word: typeof row.punctuated_word === "string" ? row.punctuated_word : undefined,
      };
    })
    .filter((w): w is NonNullable<typeof w> => w !== null);

  return normalized.sort((a, b) => a.start - b.start || a.end - b.end);
}


function extractFullTranscript(
  payload: Record<string, unknown>,
  words: Array<{ word: string }>,
): string {
  const direct =
    (payload.fullTranscript as string | undefined) ??
    (payload.full_transcript as string | undefined) ??
    (payload.transcript as string | undefined);
  if (direct?.trim()) return direct.trim();
  return words.map((w) => w.word).join(" ").trim();
}
