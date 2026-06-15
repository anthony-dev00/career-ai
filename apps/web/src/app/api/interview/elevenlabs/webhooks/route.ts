import { NextRequest, NextResponse } from "next/server";
import { InterviewStatus } from "@thorneai/db";
import { z } from "zod";

import { logger } from "@/lib/logger";

import {
  findInterviewSessionByIdentifiers,
  recordInterviewScoreSnapshot,
  recordInterviewWebhookEvent,
  updateInterviewSessionIdentifiers,
} from "@/lib/interview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ELEVENLABS_AGENT_ID = process.env.ELEVENLABS_AGENT_ID;

const scoreBlock = z
  .object({
    score: z.number().optional(),
    comments: z.string().optional(),
  })
  .partial();

const scoresSchema = z
  .object({
    content: scoreBlock.optional(),
    technical_depth: scoreBlock.optional(),
    behavioral_structure: scoreBlock.optional(),
    seniority_signal: scoreBlock.optional(),
    conciseness: scoreBlock.optional(),
    relevance: scoreBlock.optional(),
    communication_clarity: scoreBlock.optional(),
    confidence_tone: scoreBlock.optional(),
    agent_id: z.string().optional(),
    conversation_id: z.string().nullable().optional(),
  })
  .passthrough();

const webhookPayloadSchema = z
  .object({
    answer: z.string().min(1),
    question: z.string().min(1),
    scores: scoresSchema,
  })
  .passthrough();

export async function POST(request: NextRequest) {
  let payload: unknown = null;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const parsed = webhookPayloadSchema.safeParse(payload ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid payload", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { scores, answer, question } = parsed.data;
  const conversationId = scores?.conversation_id ?? null;
  const agentId = scores?.agent_id ?? ELEVENLABS_AGENT_ID ?? null;

  if (!conversationId) {
    return NextResponse.json(
      { error: "Missing conversation identifier" },
      { status: 400 },
    );
  }

  logger.info("POST /api/interview/elevenlabs/webhooks");

  try {
    const session = await findInterviewSessionByIdentifiers({
      conversationId,
    });

    if (!session) {
      return NextResponse.json({ ok: false, ignored: "session_not_found" });
    }

    await recordInterviewWebhookEvent({
      sessionId: session.id,
      payload: parsed.data,
    });

    const scoreRecord = await recordInterviewScoreSnapshot({
      sessionId: session.id,
      question,
      answer,
      conversationId,
      agentId,
      scores,
    });

    await updateInterviewSessionIdentifiers(session.id, {
      agentId: agentId ?? undefined,
      conversationId: conversationId ?? undefined,
      status: InterviewStatus.active,
    });

    return NextResponse.json({ ok: true, scoreRecordId: scoreRecord.id });
  } catch (error) {
    const prismaErrorCode =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: unknown }).code;

    if (prismaErrorCode === "P2021" || prismaErrorCode === "P2022") {
      return NextResponse.json(
        { error: "Interview storage unavailable" },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "Failed to process webhook" },
      { status: 500 },
    );
  }
}
