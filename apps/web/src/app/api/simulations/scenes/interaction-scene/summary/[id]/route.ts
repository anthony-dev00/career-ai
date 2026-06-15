import { NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

type ObjectiveStatus = "pending" | "in_progress" | "completed";

function sanitizeTranscript(text: string | null | undefined) {
  if (!text) {
    return "";
  }
  let cleaned = text.trim();
  if (!cleaned.length) {
    return "";
  }
  cleaned = cleaned.replace(/\bcm[a-z0-9]{8,}\b/gi, " ");
  cleaned = cleaned.replace(/\s{2,}/g, " ");
  return cleaned.trim();
}

function normalizeObjectiveState(
  objectives: Array<{ id: string | null; label: string }>,
  rawState: unknown,
  fallbackStatus: ObjectiveStatus,
) {
  const base = Object.fromEntries(
    objectives.map((objective, index) => {
      const fallbackKey = `objective_${index + 1}`;
      const key = objective.id ?? objective.label ?? fallbackKey;
      return [key, fallbackStatus];
    }),
  ) as Record<string, ObjectiveStatus>;

  if (!rawState || typeof rawState !== "object") {
    return base;
  }

  const source = rawState as Record<string, unknown>;
  for (const key of Object.keys(base)) {
    const value = source[key];
    if (value === "pending" || value === "in_progress" || value === "completed") {
      base[key] = value;
    }
  }

  return base;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getServerSession();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const scene = await prisma.simulationScene.findFirst({
      where: {
        id,
        task: {
          session: {
            userId,
          },
        },
      },
      include: {
        interaction: {
          include: {
            objectives: true,
          },
        },
        task: {
          select: { sessionId: true },
        },
      },
    });

    if (!scene?.interaction) {
      return NextResponse.json(
        { error: "Interaction scene not found." },
        { status: 404 },
      );
    }

    const conversation = await prisma.interactionConversationSession.findFirst({
      where: {
        interactionId: scene.interaction.id,
        userId,
        status: "completed",
      },
      orderBy: { endedAt: "desc" },
      include: {
        turns: {
          orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
        },
      },
    });

    if (!conversation) {
      return NextResponse.json(
        { error: "No completed conversation found for this scene." },
        { status: 404 },
      );
    }

    const scoreRecord = await prisma.simulationSceneScore.findUnique({
      where: {
        sceneId_userId: {
          sceneId: scene.id,
          userId,
        },
      },
    });

    const rubricScores = await prisma.interactionConversationTurnScore.findMany({
      where: {
        turn: {
          sessionId: conversation.id,
        },
      },
      include: {
        rubric: true,
      },
    });

    const transcript = conversation.turns.map((turn) => ({
      id: `${turn.speaker}-${turn.sequence}-${turn.createdAt.getTime()}`,
      speaker: turn.speaker === "agent" ? "agent" : "user",
      text: sanitizeTranscript(turn.transcript),
      turnSequence: turn.sequence,
      timestamp: turn.createdAt.getTime(),
      audioUrl: turn.audioUrl ?? undefined,
      voiceId: turn.voiceId ?? undefined,
    }));

    const fallbackStatus: ObjectiveStatus =
      conversation.objectiveState &&
      typeof conversation.objectiveState === "object"
        ? "pending"
        : "completed";
    const objectiveState = normalizeObjectiveState(
      scene.interaction.objectives,
      conversation.objectiveState,
      fallbackStatus,
    );
    const objectiveProgress = Object.fromEntries(
      scene.interaction.objectives.map((objective, index) => {
        const fallbackKey = `objective_${index + 1}`;
        const key = objective.id ?? objective.label ?? fallbackKey;
        return [
          key,
          { status: objectiveState[key] ?? fallbackStatus, label: objective.label },
        ];
      }),
    );

    return NextResponse.json({
      summary: conversation.summary ?? "Conversation completed.",
      completionReason: conversation.completionReason ?? "completed",
      score: scoreRecord?.score ?? null,
      turnsTaken: transcript.length,
      durationSec: conversation.endedAt
        ? Math.max(
            0,
            Math.round(
              (conversation.endedAt.getTime() - conversation.startedAt.getTime()) /
                1000,
            ),
          )
        : 0,
      rubric: rubricScores.map((entry) => ({
        rubricId: entry.rubricId,
        key: entry.rubric.key,
        score: entry.score,
        rationale: entry.rationale ?? undefined,
      })),
      transcript,
      objectives: objectiveProgress,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load interaction summary.",
      logTag: "[interaction-scene/summary]",
    });
  }
}
