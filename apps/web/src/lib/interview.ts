import {
  InterviewRole,
  InterviewStatus,
  type InterviewSession,
  Prisma,
} from "@thorneai/db";

import {
  getInterviewTranscriptDecision,
  INTERVIEW_TRANSCRIPT_EXACT_DUPLICATE_WINDOW_MS,
  normalizeInterviewTranscriptText,
} from "@/lib/interview-transcript";
import { prisma } from "@/lib/prisma";
import { getMembershipForUser } from "@/lib/server/organizations";

type SessionIdentifiers = {
  agentId?: string | null;
  conversationId?: string | null;
};

export type CreateInterviewSessionOptions = SessionIdentifiers & {
  userId: string;
  metadata?: Prisma.JsonValue | null;
  startedAt?: Date | null;
  status?: InterviewStatus;
};

export async function createInterviewSessionForUser(
  options: CreateInterviewSessionOptions,
) {
  const membership = await getMembershipForUser(options.userId).catch(() => null);
  const organizationId = membership?.organization?.id ?? null;

  return prisma.interviewSession.create({
    data: {
      userId: options.userId,
      organizationId: organizationId ?? undefined,
      agentId: options.agentId ?? undefined,
      conversationId: options.conversationId ?? undefined,
      status: options.status ?? InterviewStatus.created,
      startedAt: options.startedAt ?? new Date(),
      metadata: options.metadata ?? undefined,
    },
  });
}

export async function updateInterviewSessionIdentifiers(
  sessionId: string,
  identifiers: SessionIdentifiers & {
    status?: InterviewStatus;
    metadata?: Prisma.JsonValue | null;
  },
): Promise<InterviewSession> {
  return prisma.interviewSession.update({
    where: { id: sessionId },
    data: {
      agentId: identifiers.agentId ?? undefined,
      conversationId: identifiers.conversationId ?? undefined,
      status: identifiers.status ?? undefined,
      metadata: identifiers.metadata ?? undefined,
    },
  });
}

export async function markInterviewSessionStatus(
  sessionId: string,
  status: InterviewStatus,
  options: { endedAt?: Date; metadata?: Prisma.JsonValue | null } = {},
) {
  return prisma.interviewSession.update({
    where: { id: sessionId },
    data: {
      status,
      endedAt: options.endedAt ?? undefined,
      metadata: options.metadata ?? undefined,
    },
  });
}

export async function appendInterviewTranscript(options: {
  sessionId: string;
  role: InterviewRole;
  text: string;
  offsetMs?: number | null;
  turn?: number | null;
}) {
  const normalizedText = normalizeInterviewTranscriptText(options.text);
  if (!normalizedText) {
    throw new Error("Interview transcript text cannot be empty.");
  }

  return prisma.$transaction(async (tx) => {
    const exactMatchCutoff = new Date(
      Date.now() - INTERVIEW_TRANSCRIPT_EXACT_DUPLICATE_WINDOW_MS,
    );
    const recentSameRoleTranscripts = await tx.interviewTranscript.findMany({
      where: {
        sessionId: options.sessionId,
        role: options.role,
        createdAt: { gte: exactMatchCutoff },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
    });

    const exactMatch = recentSameRoleTranscripts.find((entry) => {
      if (
        normalizeInterviewTranscriptText(entry.text) !== normalizedText
      ) {
        return false;
      }

      if (options.turn == null || entry.turn == null) {
        return true;
      }

      return entry.turn === options.turn;
    });

    if (exactMatch) {
      if (
        (exactMatch.offsetMs == null && options.offsetMs != null) ||
        (exactMatch.turn == null && options.turn != null)
      ) {
        return tx.interviewTranscript.update({
          where: { id: exactMatch.id },
          data: {
            offsetMs: options.offsetMs ?? exactMatch.offsetMs ?? undefined,
            turn: options.turn ?? exactMatch.turn ?? undefined,
          },
        });
      }

      return exactMatch;
    }

    const latestTranscript = await tx.interviewTranscript.findFirst({
      where: { sessionId: options.sessionId },
      orderBy: { createdAt: "desc" },
    });

    const decision = latestTranscript
      ? getInterviewTranscriptDecision(
          {
            role: latestTranscript.role,
            text: latestTranscript.text,
            createdAt: latestTranscript.createdAt,
          },
          {
            role: options.role,
            text: normalizedText,
            createdAt: new Date(),
          },
        )
      : { action: "append" as const, text: normalizedText };

    if (latestTranscript && decision.action === "update") {
      return tx.interviewTranscript.update({
        where: { id: latestTranscript.id },
        data: {
          text: decision.text,
          offsetMs: options.offsetMs ?? latestTranscript.offsetMs ?? undefined,
          turn: options.turn ?? latestTranscript.turn ?? undefined,
        },
      });
    }

    if (latestTranscript && decision.action === "ignore") {
      if (
        (latestTranscript.offsetMs == null && options.offsetMs != null) ||
        (latestTranscript.turn == null && options.turn != null)
      ) {
        return tx.interviewTranscript.update({
          where: { id: latestTranscript.id },
          data: {
            offsetMs:
              options.offsetMs ?? latestTranscript.offsetMs ?? undefined,
            turn: options.turn ?? latestTranscript.turn ?? undefined,
          },
        });
      }

      return latestTranscript;
    }

    return tx.interviewTranscript.create({
      data: {
        sessionId: options.sessionId,
        role: options.role,
        text: normalizedText,
        offsetMs: options.offsetMs ?? undefined,
        turn: options.turn ?? undefined,
      },
    });
  });
}

export async function recordInterviewWebhookEvent(options: {
  sessionId: string;
  payload: unknown;
}) {
  const normalizedPayload =
    options.payload === null
      ? Prisma.JsonNull
      : (options.payload as Prisma.InputJsonValue);

  return prisma.interviewWebhookEvent.create({
    data: {
      sessionId: options.sessionId,
      payload: normalizedPayload,
    },
  });
}

type ScoreBlockInput =
  | {
      score?: number | null;
      comments?: string | null;
    }
  | null
  | undefined;

export type InterviewScoreSnapshotInput = {
  sessionId: string;
  question: string;
  answer: string;
  conversationId?: string | null;
  agentId?: string | null;
  scores?: {
    content?: ScoreBlockInput;
    technical_depth?: ScoreBlockInput;
    behavioral_structure?: ScoreBlockInput;
    seniority_signal?: ScoreBlockInput;
    conciseness?: ScoreBlockInput;
    relevance?: ScoreBlockInput;
    communication_clarity?: ScoreBlockInput;
    confidence_tone?: ScoreBlockInput;
  } | null;
};

const normalizeScoreBlock = (block: ScoreBlockInput) => {
  const score =
    typeof block?.score === "number" && Number.isFinite(block.score)
      ? block.score
      : undefined;
  const comments =
    typeof block?.comments === "string" && block.comments.trim().length > 0
      ? block.comments.trim()
      : undefined;

  return { score, comments };
};

export async function recordInterviewScoreSnapshot(
  input: InterviewScoreSnapshotInput,
) {
  const question = input.question.trim();
  const answer = input.answer.trim();

  const content = normalizeScoreBlock(input.scores?.content);
  const technicalDepth = normalizeScoreBlock(input.scores?.technical_depth);
  const behavioralStructure = normalizeScoreBlock(
    input.scores?.behavioral_structure,
  );
  const senioritySignal = normalizeScoreBlock(input.scores?.seniority_signal);
  const conciseness = normalizeScoreBlock(input.scores?.conciseness);
  const relevance = normalizeScoreBlock(input.scores?.relevance);
  const communicationClarity = normalizeScoreBlock(
    input.scores?.communication_clarity,
  );
  const confidenceTone = normalizeScoreBlock(input.scores?.confidence_tone);

  return prisma.$transaction(async (tx) => {
    const duplicateCutoff = new Date(Date.now() - 2 * 60 * 1000);
    const existing = await tx.interviewSessionScore.findFirst({
      where: {
        sessionId: input.sessionId,
        conversationId: input.conversationId ?? undefined,
        question,
        answer,
        createdAt: { gte: duplicateCutoff },
      },
      orderBy: { createdAt: "desc" },
    });

    if (existing) {
      return existing;
    }

    return tx.interviewSessionScore.create({
      data: {
        sessionId: input.sessionId,
        conversationId: input.conversationId ?? undefined,
        agentId: input.agentId ?? undefined,
        question,
        answer,
        contentScore: content.score,
        contentComments: content.comments,
        technicalDepthScore: technicalDepth.score,
        technicalDepthComments: technicalDepth.comments,
        behavioralStructureScore: behavioralStructure.score,
        behavioralStructureComments: behavioralStructure.comments,
        seniorityScore: senioritySignal.score,
        seniorityComments: senioritySignal.comments,
        concisenessScore: conciseness.score,
        concisenessComments: conciseness.comments,
        relevanceScore: relevance.score,
        relevanceComments: relevance.comments,
        communicationClarityScore: communicationClarity.score,
        communicationClarityComments: communicationClarity.comments,
        confidenceScore: confidenceTone.score,
        confidenceComments: confidenceTone.comments,
      },
    });
  });
}

export async function findInterviewSessionByIdentifiers(options: {
  sessionId?: string;
  conversationId?: string | null;
}): Promise<InterviewSession | null> {
  if (options.sessionId) {
    return prisma.interviewSession.findUnique({ where: { id: options.sessionId } });
  }

  if (!options.conversationId) {
    return null;
  }

  return prisma.interviewSession.findFirst({
    where: { conversationId: options.conversationId ?? undefined },
    orderBy: { createdAt: "desc" },
  });
}
