import { notFound, redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import type { InteractionTurnScoreSnapshot } from "@/types/simulations/scoring";
import {
  ResultsClient,
  type ResultsInteractionTranscriptEntry,
} from "./ResultsClient";

function parseJsonArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((entry): entry is string => typeof entry === "string");
}

function parseJsonRecord(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function serializeTurnScore(
  row: {
    id: string;
    sceneId: string;
    userId: string;
    conversationId: string;
    turnId: string;
    sequence: number;
    status: string;
    attempts: number;
    llmScore: number | null;
    audioScore: number | null;
    finalScore: number | null;
    rationale: string | null;
    focusObjectives: unknown;
    suggestions: unknown;
    objectiveContext: unknown;
    audioAnalysis: unknown;
    error: string | null;
    startedAt: Date | null;
    completedAt: Date | null;
    updatedAt: Date;
  },
): InteractionTurnScoreSnapshot {
  return {
    id: row.id,
    sceneId: row.sceneId,
    userId: row.userId,
    conversationId: row.conversationId,
    turnId: row.turnId,
    sequence: row.sequence,
    status: row.status as InteractionTurnScoreSnapshot["status"],
    attempts: row.attempts,
    llmScore: row.llmScore,
    audioScore: row.audioScore,
    finalScore: row.finalScore,
    rationale: row.rationale,
    focusObjectives: parseJsonArray(row.focusObjectives),
    suggestions: parseJsonArray(row.suggestions),
    objectiveContext: parseJsonRecord(row.objectiveContext),
    audioAnalysis: parseJsonRecord(row.audioAnalysis),
    error: row.error,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export default async function SimulationResultsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession();
  const userId = session?.user?.id;
  if (!userId) {
    redirect("/auth/signin");
  }

  const { id: simulationId } = await params;
  const simulation = await prisma.simulationSession.findFirst({
    where: {
      id: simulationId,
      userId,
    },
    select: { id: true },
  });

  if (!simulation) {
    notFound();
  }

  const interactionScenes = await prisma.simulationScene.findMany({
    where: {
      type: "INTERACTION",
      task: {
        sessionId: simulationId,
        session: { userId },
      },
    },
    select: {
      id: true,
      title: true,
      interaction: {
        select: {
          conversations: {
            where: { userId },
            orderBy: { startedAt: "desc" },
            take: 1,
            select: {
              turns: {
                orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
                select: {
                  id: true,
                  speaker: true,
                  transcript: true,
                  sequence: true,
                  createdAt: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const interactionSceneIds = interactionScenes.map((scene) => scene.id);
  const turnScoreRows = interactionSceneIds.length
    ? await prisma.interactionTurnScore.findMany({
        where: {
          sceneId: { in: interactionSceneIds },
          userId,
        },
        orderBy: [{ sceneId: "asc" }, { sequence: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          sceneId: true,
          userId: true,
          conversationId: true,
          turnId: true,
          sequence: true,
          status: true,
          attempts: true,
          llmScore: true,
          audioScore: true,
          finalScore: true,
          rationale: true,
          focusObjectives: true,
          suggestions: true,
          objectiveContext: true,
          audioAnalysis: true,
          error: true,
          startedAt: true,
          completedAt: true,
          updatedAt: true,
          createdAt: true,
        },
      })
    : [];

  const initialInteractionTranscripts: Record<
    string,
    ResultsInteractionTranscriptEntry[]
  > = {};
  for (const scene of interactionScenes) {
    const turns = scene.interaction?.conversations[0]?.turns ?? [];
    if (!turns.length) {
      continue;
    }
    initialInteractionTranscripts[scene.id] = turns.map((turn) => ({
      id: turn.id,
      speaker: turn.speaker === "agent" ? "agent" : "user",
      text: turn.transcript ?? "",
      turnSequence: turn.sequence,
      timestamp: turn.createdAt.getTime(),
    }));
  }

  const initialInteractionTurnScores: Record<
    string,
    InteractionTurnScoreSnapshot[]
  > = {};
  for (const row of turnScoreRows) {
    const snapshot = serializeTurnScore(row);
    if (!initialInteractionTurnScores[row.sceneId]) {
      initialInteractionTurnScores[row.sceneId] = [snapshot];
      continue;
    }
    initialInteractionTurnScores[row.sceneId].push(snapshot);
  }

  return (
    <ResultsClient
      initialInteractionTranscripts={initialInteractionTranscripts}
      initialInteractionTurnScores={initialInteractionTurnScores}
    />
  );
}
