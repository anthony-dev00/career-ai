import { Prisma, prisma, SimulationSceneScoreStatus } from "@thorneai/db";
import { withLLMSpan } from "@thorneai/logger";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { inngest } from "../../inngest";
import { workSimulationLogger } from "../../logger";
import { workSimulationTurnScorerAgent } from "../../agents/work-simulation";
import { featuresPayloadSchema } from "../speech/schemas";
import { buildEnhancedScorecard, overallScore } from "../speech/scorecard";
import { z } from "zod";
import Redis from "ioredis";

export const INTERACTION_TURN_SCORE_EVENT = "simulation/interaction-turn.score";
export const INTERACTION_SCORING_CHANNEL_PREFIX =
  "simulation:interaction-turn-scoring:";

// ---------------------------------------------------------------------------
// Redis
// ---------------------------------------------------------------------------

let _redis: Redis | null = null;

function getRedis(): Redis {
  if (!_redis) {
    const url = process.env.REDIS_URL;
    if (!url) throw new Error("REDIS_URL is not set");
    const client = new Redis(url, {
      maxRetriesPerRequest: 3,
      enableOfflineQueue: false,
      lazyConnect: false,
    });
    client.on("error", (err) => {
      workSimulationLogger.error("Redis connection error", { error: String(err) });
      if (_redis === client) _redis = null;
    });
    _redis = client;
  }
  return _redis;
}

async function publishSceneEvent(
  sceneId: string,
  payload: Record<string, unknown>,
) {
  const redis = getRedis();
  await redis.publish(
    `${INTERACTION_SCORING_CHANNEL_PREFIX}${sceneId}`,
    JSON.stringify(payload),
  );
}

// ---------------------------------------------------------------------------
// LLM scoring
// ---------------------------------------------------------------------------

const turnLlmScoreSchema = z.object({
  score: z.number().min(0).max(100),
  rationale: z.string(),
  focus_objectives: z.array(z.string()).optional().transform((v) => v ?? []),
  suggestions: z.array(z.string()).optional().transform((v) => v ?? []),
});

type TurnLlmScore = z.infer<typeof turnLlmScoreSchema>;

async function scoreTurnLlm(params: {
  turnText: string;
  objectives: Array<{ id: string; label: string; completionSignal: string | null }>;
  priorAgentText: string | null;
  objectiveState: Record<string, string>;
  // Cost-attribution context (optional — caller threads them when
  // available so the spend tags up correctly per org / user / session).
  organizationId?: string | null;
  userId?: string;
  sessionId?: string;
}): Promise<TurnLlmScore> {
  if (!params.turnText.trim()) throw new Error("Missing turn transcript");

  const objectiveLines = params.objectives.map((obj) => {
    const status = params.objectiveState[obj.id] ?? "pending";
    const signal = obj.completionSignal ? ` | completion signal: ${obj.completionSignal}` : "";
    return `- ${obj.label} (status=${status})${signal}`;
  });

  const userPrompt = [
    "Score this user turn from 0 to 100 with a generous rubric.",
    `Prior agent utterance: ${params.priorAgentText ?? "N/A"}`,
    "Objectives:",
    ...objectiveLines,
    `User utterance: ${params.turnText}`,
  ].join("\n");

  const result = await withLLMSpan(
    {
      system: "openai",
      model: process.env.WORK_SIM_MODEL ?? "gpt-5-mini",
      operation: "chat",
      sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_SCORING_LIVE,
      sourceType: "interaction_conversation_session",
      sourceId: params.sessionId,
      tenantId: params.organizationId ?? undefined,
      userId: params.userId,
    },
    async () => {
      const r = await workSimulationTurnScorerAgent.generate(
        [{ role: "user", content: userPrompt }],
        {
          structuredOutput: {
            schema: turnLlmScoreSchema as never,
            instructions: "Return only valid JSON that matches the schema exactly.",
          },
        } as never,
      );
      const usage = (r as unknown as { totalUsage?: { inputTokens?: number; outputTokens?: number }; usage?: { inputTokens?: number; outputTokens?: number } }).totalUsage
        ?? (r as unknown as { usage?: { inputTokens?: number; outputTokens?: number } }).usage;
      const modelId = (r as unknown as { response?: { modelId?: string } }).response?.modelId;
      return {
        ...r,
        inputTokens: usage?.inputTokens,
        outputTokens: usage?.outputTokens,
        model: modelId?.replace(/^[^/]+\//, ""),
      };
    },
  );

  if (result.error || !result.object) {
    throw result.error ?? new Error("Turn LLM scoring failed.");
  }

  return turnLlmScoreSchema.parse(result.object);
}

// ---------------------------------------------------------------------------
// Audio scoring via /speech/features
// ---------------------------------------------------------------------------

async function scoreTurnAudio(
  audioUrl: string,
): Promise<{ audioScore: number; audioAnalysis: Record<string, unknown> } | null> {
  const serviceBase = (
    process.env.SERVICE_INTERNAL_URL ??
    process.env.NEXT_PUBLIC_BACKEND_URL ??
    "http://localhost:8000"
  ).replace(/\/$/, "");

  const resolvedUrl = audioUrl.startsWith("/")
    ? `${serviceBase}${audioUrl}`
    : audioUrl;

  const audioRes = await fetch(resolvedUrl, { signal: AbortSignal.timeout(30_000) });
  if (!audioRes.ok) {
    throw new Error(`Failed to fetch audio (${audioRes.status}): ${resolvedUrl}`);
  }
  const audioBuffer = await audioRes.arrayBuffer();

  const form = new FormData();
  form.append("audio_file", new Blob([audioBuffer], { type: "audio/wav" }), "audio.wav");

  const featuresRes = await fetch(`${serviceBase}/speech/features`, {
    method: "POST",
    headers: { "x-internal-secret": process.env.INTERNAL_SECRET ?? "" },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  if (!featuresRes.ok) {
    const body = await featuresRes.text().catch(() => "");
    throw new Error(`Feature extraction failed (${featuresRes.status}): ${body.slice(0, 300)}`);
  }

  const raw = (await featuresRes.json()) as unknown;
  const features = featuresPayloadSchema.parse(raw);

  const durationSeconds = features.opensmile?.duration_s ?? features.librosa?.duration_s ?? null;
  const dimensions = buildEnhancedScorecard([], features, durationSeconds, null);
  const audioScore = Math.round(overallScore(dimensions));

  return {
    audioScore,
    audioAnalysis: {
      overall_score: audioScore,
      wpm: features.wpm,
      dimensions: dimensions.map((d) => ({ key: d.key, score: d.score })),
      features,
    },
  };
}

// ---------------------------------------------------------------------------
// Scene score rebuild (mirrors Python _rebuild_scene_score_async)
// ---------------------------------------------------------------------------

async function rebuildSceneScore(params: {
  sceneId: string;
  sessionId: string;
  userId: string;
}): Promise<Record<string, unknown>> {
  const { sceneId, sessionId, userId } = params;

  const [turnRows, totalUserTurns, sceneProgress, sceneMeta] = await Promise.all([
    prisma.interactionTurnScore.findMany({
      where: { sceneId, userId },
      include: { turn: true },
      orderBy: [{ sequence: "asc" }, { updatedAt: "asc" }],
    }),
    prisma.interactionConversationTurn.count({
      where: { sessionId, speaker: "user" },
    }),
    prisma.simulationSceneProgress.findFirst({
      where: { sceneId, userId },
    }),
    prisma.simulationScene.findFirst({
      where: { id: sceneId },
      include: { task: true },
    }),
  ]);

  const completedScores = turnRows.filter(
    (r) => r.status === "completed" && r.finalScore !== null,
  );
  const avgScore =
    completedScores.length > 0
      ? completedScores.reduce((s, r) => s + Number(r.finalScore), 0) /
        completedScores.length
      : null;

  const hasRunning = turnRows.some((r) =>
    ["queued", "running"].includes(r.status),
  );
  const hasFailed = turnRows.some((r) => r.status === "failed");
  const sceneCompleted = Boolean(sceneProgress?.completed);

  let sceneStatus: SimulationSceneScoreStatus;
  if (sceneCompleted && !hasRunning) {
    sceneStatus = hasFailed
      ? SimulationSceneScoreStatus.failed
      : SimulationSceneScoreStatus.completed;
  } else {
    sceneStatus = SimulationSceneScoreStatus.running;
  }

  const breakdownTurns = turnRows.map((sr) => {
    let audioStatus: string;
    if (sr.status === "queued") audioStatus = "pending";
    else if (sr.status === "running") audioStatus = "processing";
    else if (sr.status === "completed") audioStatus = "completed";
    else audioStatus = "failed";

    return {
      id: sr.id,
      turnId: sr.turnId,
      sequence: sr.sequence,
      transcript: sr.turn.transcript,
      audioKey: null,
      audioUrl: sr.turn.audioUrl,
      status: audioStatus,
      overallScore: sr.finalScore,
      summary: sr.rationale,
      scorecard: [],
      report: null,
      turnScore:
        sr.llmScore !== null || sr.rationale
          ? {
              score: Math.round(Math.max(0, Math.min(100, Number(sr.llmScore ?? sr.finalScore ?? 0)))),
              rationale: sr.rationale ?? "No rationale generated.",
              focusObjectives: Array.isArray(sr.focusObjectives) ? sr.focusObjectives : [],
              suggestions: Array.isArray(sr.suggestions) ? sr.suggestions : [],
            }
          : null,
      startedAt: sr.startedAt?.toISOString() ?? null,
      completedAt: sr.completedAt?.toISOString() ?? null,
      error: sr.error,
    };
  });

  const breakdown = {
    type: "interaction",
    summary: `Scored ${completedScores.length}/${Math.max(totalUserTurns, 1)} user turns.`,
    audio: {
      totalTurns: totalUserTurns,
      completedTurns: completedScores.length,
      averageScore: avgScore !== null ? Math.round(avgScore * 10) / 10 : null,
      turns: breakdownTurns,
    },
  };

  const upserted = await prisma.simulationSceneScore.upsert({
    where: { sceneId_userId: { sceneId, userId } },
    create: {
      sceneId,
      userId,
      score: avgScore ?? 0,
      maxScore: 100,
      status: sceneStatus,
      breakdown: breakdown as Prisma.InputJsonValue,
      error: sceneStatus === "failed" ? "One or more interaction turns failed to score." : null,
    },
    update: {
      score: avgScore ?? 0,
      status: sceneStatus,
      breakdown: breakdown as Prisma.InputJsonValue,
      error: sceneStatus === "failed" ? "One or more interaction turns failed to score." : null,
    },
  });

  // Recompute session overall score
  const sceneIds = await prisma.simulationScene.findMany({
    where: { task: { session: { id: sessionId } } },
    select: { id: true },
  });
  const sceneScores = await prisma.simulationSceneScore.findMany({
    where: {
      userId,
      status: "completed",
      sceneId: { in: sceneIds.map((s) => s.id) },
    },
    include: { scene: true },
  });

  const weights: Record<string, number> = {
    CHOICE: 0.3,
    CLASSIFY: 0.2,
    INTERACTION: 0.5,
    DESCRIPTION: 0.0,
  };
  let weightedSum = 0;
  let totalWeight = 0;
  for (const ss of sceneScores) {
    if (!ss.maxScore) continue;
    const w = weights[ss.scene.type] ?? 0.1;
    weightedSum += w * (Number(ss.score) / Number(ss.maxScore));
    totalWeight += w;
  }
  const overallScore =
    totalWeight > 0
      ? Math.max(0, Math.min(100, (weightedSum / totalWeight) * 100))
      : null;

  await prisma.simulationSession.updateMany({
    where: { id: sessionId },
    data: { overallScore },
  });

  const snapshot = {
    sceneId,
    sceneType: "INTERACTION",
    status: upserted.status,
    score: upserted.score,
    maxScore: upserted.maxScore,
    breakdown,
    error: upserted.error,
    updatedAt: upserted.updatedAt.toISOString(),
    taskId: sceneMeta?.task?.id ?? null,
    taskName: sceneMeta?.task?.name ?? null,
    taskDescription: sceneMeta?.task?.description ?? null,
    sceneTitle: sceneMeta?.title ?? null,
    progress:
      totalUserTurns > 0
        ? Math.round((completedScores.length / totalUserTurns) * 100)
        : 0,
    message:
      sceneStatus === "completed" ? "Scoring complete" : "Scoring in progress",
  };

  return { scene: snapshot, overallScore, sessionId };
}

// ---------------------------------------------------------------------------
// Inngest function
// ---------------------------------------------------------------------------

export const scoreTurnFunction = inngest.createFunction(
  {
    id: "score-interaction-turn",
    name: "Score Interaction Turn",
    retries: 3,
    concurrency: { limit: 10 },
    triggers: [{ event: INTERACTION_TURN_SCORE_EVENT }],
  },
  async ({ event }: { event: { data: Record<string, unknown> } }) => {
    const eventDataSchema = z.object({
      sceneId: z.string(),
      sessionId: z.string(),
      userId: z.string(),
      turnId: z.string(),
      transcript: z.string().nullable().optional(),
      audioUrl: z.string().nullable().optional(),
    });
    const { sceneId, sessionId, userId, turnId, transcript, audioUrl } =
      eventDataSchema.parse(event.data);

    const logger = workSimulationLogger.child({ turnId, sceneId });

    // Load context
    const [scene, interaction, conversation, turn] = await Promise.all([
      prisma.simulationScene.findFirst({ where: { id: sceneId } }),
      prisma.simulationSceneInteraction.findFirst({
        where: { sceneId },
        include: {
          objectives: { orderBy: { order: "asc" } },
        },
      }),
      prisma.interactionConversationSession.findFirst({
        where: { id: sessionId },
      }),
      prisma.interactionConversationTurn.findFirst({ where: { id: turnId } }),
    ]);

    if (!scene) throw new Error(`Scene not found: ${sceneId}`);
    if (!interaction) throw new Error(`Interaction not found for scene: ${sceneId}`);
    if (!conversation) throw new Error(`Conversation not found: ${sessionId}`);
    if (!conversation.userId || conversation.userId !== userId)
      throw new Error("Conversation user mismatch");
    if (!turn) throw new Error(`Turn not found: ${turnId}`);
    if ((turn.speaker ?? "").toLowerCase() !== "user")
      return { status: "skipped", reason: "non_user_turn" };

    // Upsert turn score row as "running"
    let turnScore = await prisma.interactionTurnScore.findFirst({
      where: { turnId },
    });

    if (!turnScore) {
      try {
        turnScore = await prisma.interactionTurnScore.create({
          data: {
            sceneId,
            userId,
            conversationId: sessionId,
            turnId,
            sequence: turn.sequence,
            status: "running",
            attempts: 1,
            startedAt: new Date(),
          },
        });
      } catch {
        turnScore = await prisma.interactionTurnScore.findFirstOrThrow({
          where: { turnId },
        });
      }
    }

    if (turnScore.status === "completed") {
      return { status: "already_completed" };
    }

    await prisma.interactionTurnScore.update({
      where: { id: turnScore.id },
      data: {
        status: "running",
        attempts: { increment: 1 },
        error: null,
        startedAt: new Date(),
        completedAt: null,
      },
    });

    await publishSceneEvent(sceneId, {
      type: "turn-update",
      sceneId,
      sessionId,
      turn: { id: turnScore.id, turnId, status: "running" },
    });

    // Resolve turn text and audio URL
    const turnText =
      transcript !== undefined && transcript !== null
        ? transcript
        : (turn.transcript ?? "");
    const effectiveAudioUrl = audioUrl ?? turn.audioUrl ?? null;

    // Load prior agent turn and objective state
    const history = await prisma.interactionConversationTurn.findMany({
      where: { sessionId },
      orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
    });
    const priorAgent =
      [...history]
        .reverse()
        .find(
          (r) =>
            (r.speaker ?? "").toLowerCase() === "agent" &&
            r.createdAt <= turn.createdAt,
        ) ?? null;

    const rawObjectiveState = conversation.objectiveState as Record<string, string> | null;
    const objectiveState: Record<string, string> = {};
    if (rawObjectiveState && typeof rawObjectiveState === "object") {
      for (const [k, v] of Object.entries(rawObjectiveState)) {
        if (["pending", "in_progress", "completed"].includes(v)) {
          objectiveState[k] = v;
        }
      }
    }

    // Run LLM and audio scoring concurrently
    const errors: string[] = [];
    let llmScore: number | null = null;
    let rationale: string | null = null;
    let focusObjectives: string[] = [];
    let suggestions: string[] = [];
    let audioScore: number | null = null;
    let audioAnalysis: Record<string, unknown> | null = null;

    const [llmResult, audioResult] = await Promise.allSettled([
      scoreTurnLlm({
        turnText,
        objectives: interaction.objectives,
        priorAgentText: priorAgent?.transcript ?? null,
        objectiveState,
        organizationId: conversation.organizationId ?? null,
        userId,
        sessionId,
      }),
      effectiveAudioUrl ? scoreTurnAudio(effectiveAudioUrl) : Promise.resolve(null),
    ]);

    if (llmResult.status === "fulfilled") {
      llmScore = llmResult.value.score;
      rationale = llmResult.value.rationale;
      focusObjectives = llmResult.value.focus_objectives;
      suggestions = llmResult.value.suggestions;
    } else {
      logger.error("LLM turn scoring failed", { error: llmResult.reason });
      errors.push(String(llmResult.reason));
    }

    if (audioResult.status === "fulfilled" && audioResult.value) {
      audioScore = audioResult.value.audioScore;
      audioAnalysis = audioResult.value.audioAnalysis;
    } else if (audioResult.status === "rejected") {
      logger.warn("Audio turn scoring failed", { error: audioResult.reason });
      errors.push(String(audioResult.reason));
    }

    // Compute final score (80/20 blend, +5 bonus, mirrors Python)
    let finalScore: number | null;
    if (llmScore !== null && audioScore !== null) {
      finalScore = Math.round(Math.max(0, Math.min(100, llmScore * 0.8 + audioScore * 0.2 + 5)));
    } else if (llmScore !== null) {
      finalScore = Math.round(Math.max(0, Math.min(100, llmScore + 5)));
    } else if (audioScore !== null) {
      finalScore = Math.round(Math.max(0, Math.min(100, audioScore + 3)));
    } else {
      finalScore = null;
    }

    const completedAt = new Date();
    const status = finalScore !== null ? "completed" : "failed";

    const updated = await prisma.interactionTurnScore.update({
      where: { id: turnScore.id },
      data: {
        status,
        llmScore,
        audioScore,
        finalScore,
        rationale,
        focusObjectives: focusObjectives as Prisma.InputJsonValue,
        suggestions: suggestions as Prisma.InputJsonValue,
        objectiveContext: {
          objectiveState,
          completedObjectives: interaction.objectives
            .filter((o) => objectiveState[o.id] === "completed")
            .map((o) => o.label),
          nextObjective:
            interaction.objectives.find((o) => objectiveState[o.id] !== "completed")
              ?.label ?? null,
          priorAgentSpeech: priorAgent?.transcript ?? null,
          currentUserSpeech: turnText,
        } as Prisma.InputJsonValue,
        audioAnalysis:
          audioAnalysis === null
            ? Prisma.JsonNull
            : (audioAnalysis as Prisma.InputJsonValue),
        error:
          status === "failed"
            ? errors.join("; ") || "Unable to compute final turn score"
            : null,
        completedAt,
      },
    });

    await publishSceneEvent(sceneId, {
      type: "turn-update",
      sceneId,
      sessionId,
      turn: {
        id: updated.id,
        sceneId: updated.sceneId,
        userId: updated.userId,
        conversationId: updated.conversationId,
        turnId: updated.turnId,
        sequence: updated.sequence,
        status: updated.status,
        attempts: updated.attempts,
        llmScore: updated.llmScore,
        audioScore: updated.audioScore,
        finalScore: updated.finalScore,
        rationale: updated.rationale,
        focusObjectives: updated.focusObjectives,
        suggestions: updated.suggestions,
        objectiveContext: updated.objectiveContext,
        audioAnalysis: updated.audioAnalysis,
        error: updated.error,
        startedAt: updated.startedAt?.toISOString() ?? null,
        completedAt: updated.completedAt?.toISOString() ?? null,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });

    const sceneResult = await rebuildSceneScore({ sceneId, sessionId, userId });

    await publishSceneEvent(sceneId, {
      type: "scene-update",
      sceneId,
      sessionId,
      scene: sceneResult.scene,
    });

    logger.info("Turn scored", { turnId, status, finalScore });
    return { turn: { id: turnScore.id, status, finalScore }, scene: sceneResult.scene };
  },
);
