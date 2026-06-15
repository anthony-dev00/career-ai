import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withStreamingLLMSpan } from "@thorneai/logger";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { logger } from "@/lib/logger";
import {
  CAREER_CLUSTERS,
  CAREER_CLUSTER_ROLES,
} from "@/types/simulations/data";
import { getOpenAIClient } from "@/lib/openai";
import { toInputMessage } from "@/lib/openai/messages";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getServerSession } from "@/lib/auth/server";
import { prisma, type Prisma } from "@/lib/prisma";
import { getMembershipForUser } from "@/lib/server/organizations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TRANSCRIPT_VERSIONS = 3;
const RESPONSES_MODEL = "gpt-4.1-nano";

const transcriptMutationSchema = z.object({
  intent: z.literal("transcript").optional(),
  session_id: z.string().trim().min(1, "session_id is required"),
  transcript_json: z.record(z.unknown()).default({}),
});

const scriptGenerationSchema = z.object({
  intent: z.literal("script"),
  session_id: z.string().trim().min(1).optional(),
  create_new_version: z.boolean().optional().default(true),
  cluster: z
    .enum(CAREER_CLUSTERS as [string, ...string[]], {
      errorMap: () => ({
        message: "Please choose a valid career cluster.",
      }),
    })
    .optional(),
  role: z
    .string()
    .min(2, "Role must be at least 2 characters.")
    .max(80, "Role must be shorter than 80 characters.")
    .optional(),
  durationMinutes: z.number().int().min(1).max(5).optional().default(1),
  difficulty: z.enum(["easy", "medium", "hard"]).optional().default("easy"),
});

type ScriptDifficulty = "easy" | "medium" | "hard";

const DIFFICULTY_PROFILES: Record<
  ScriptDifficulty,
  {
    gradeLabel: string;
    sentenceCap: number;
    wordTarget: string;
    toneNote: string;
  }
> = {
  easy: {
    gradeLabel: "Grade 4",
    sentenceCap: 12,
    wordTarget: "110-140",
    toneNote: "everyday words, present tense, very concrete examples",
  },
  medium: {
    gradeLabel: "Grade 7",
    sentenceCap: 16,
    wordTarget: "130-170",
    toneNote:
      "professional workplace tone, one or two role-specific terms with a brief inline gloss",
  },
  hard: {
    gradeLabel: "Grade 10",
    sentenceCap: 22,
    wordTarget: "150-200",
    toneNote:
      "industry voice with real terminology, one nuanced trade-off framed in plain English",
  },
};

function buildUserPrompt({
  cluster,
  role,
  durationMinutes,
  difficulty,
}: {
  cluster: string;
  role: string;
  durationMinutes: number;
  difficulty: ScriptDifficulty;
}) {
  const profile = DIFFICULTY_PROFILES[difficulty];
  return [
    `Career cluster: ${cluster}`,
    `Role focus: ${role}`,
    `Difficulty: ${difficulty} (${profile.gradeLabel} reading level).`,
    `Session length: ${durationMinutes} minute${
      durationMinutes === 1 ? "" : "s"
    } (~${durationMinutes * 60} seconds).`,
    "",
    "Learner profile: neurodiverse high-school student practicing spoken confidence for work-like conversations.",
    "",
    "Instructions:",
    "- Write a single markdown speech with an introduction, 2 short body sections, and a confident closing.",
    `- Target ${profile.gradeLabel} reading level: ${profile.toneNote}, sentences under ${profile.sentenceCap} words.`,
    "- Use correct grammar, spelling, and punctuation while staying simple and natural.",
    `- Aim for ${profile.wordTarget} words total so it reads aloud in roughly ${durationMinutes} minute${durationMinutes === 1 ? "" : "s"}.`,
    "- Keep sentences conversational and concrete so the learner can read them aloud without improvising.",
    "- Reuse cluster/role specifics so the learner imagines realistic tasks or customer interactions.",
    "- Use GitHub-flavored Markdown (headings, bullet lists) and keep paragraphs under 50 words.",
  ].join("\n");
}

function normalizeTranscriptPayload(
  rawPayload: unknown,
): Record<string, unknown> {
  if (
    !rawPayload ||
    typeof rawPayload !== "object" ||
    Array.isArray(rawPayload)
  ) {
    return {};
  }
  return rawPayload as Record<string, unknown>;
}

function normalizeTranscriptText(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/\s+/g, " ").trim();
}

function extractTranscriptFromWordRows(rows: unknown): string {
  if (!Array.isArray(rows)) {
    return "";
  }

  const orderedWords = rows
    .filter(
      (word): word is Record<string, unknown> =>
        Boolean(word) && typeof word === "object",
    )
    .sort((a, b) => {
      const aStart = typeof a.start === "number" ? a.start : 0;
      const bStart = typeof b.start === "number" ? b.start : 0;
      if (aStart !== bStart) {
        return aStart - bStart;
      }
      const aEnd = typeof a.end === "number" ? a.end : aStart;
      const bEnd = typeof b.end === "number" ? b.end : bStart;
      return aEnd - bEnd;
    });

  return normalizeTranscriptText(
    orderedWords
      .map((word) =>
        normalizeTranscriptText(
          word.punctuated_word ?? word.word ?? word.text ?? "",
        ),
      )
      .filter(Boolean)
      .join(" "),
  );
}

function extractFullTranscript(payload: Record<string, unknown>): string {
  const direct =
    payload.fullTranscript ?? payload.full_transcript ?? payload.transcript;
  const normalizedDirect = normalizeTranscriptText(direct);
  if (normalizedDirect) {
    return normalizedDirect;
  }

  const wordsTranscript = extractTranscriptFromWordRows(payload.words);
  if (wordsTranscript) {
    return wordsTranscript;
  }

  const interimTranscript = extractTranscriptFromWordRows(
    payload.interim_words,
  );
  if (interimTranscript) {
    return interimTranscript;
  }

  const turns = Array.isArray(payload.turns) ? payload.turns : [];
  if (turns.length) {
    const orderedTurns = turns
      .filter(
        (turn): turn is Record<string, unknown> =>
          Boolean(turn) && typeof turn === "object",
      )
      .sort((a, b) => {
        const aOrder = typeof a.turnOrder === "number" ? a.turnOrder : 0;
        const bOrder = typeof b.turnOrder === "number" ? b.turnOrder : 0;
        if (aOrder !== bOrder) return aOrder - bOrder;
        const aUpdated = typeof a.updatedAt === "number" ? a.updatedAt : 0;
        const bUpdated = typeof b.updatedAt === "number" ? b.updatedAt : 0;
        return aUpdated - bUpdated;
      });

    return normalizeTranscriptText(
      orderedTurns
        .map((turn) =>
          normalizeTranscriptText(turn.finalText ?? turn.interimText ?? ""),
        )
        .filter(Boolean)
        .join(" "),
    );
  }

  return "";
}

function serializeTranscriptVersion(version: {
  id: string;
  version: number;
  transcript: string | null;
  transcriptData: unknown;
  isFinal: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: version.id,
    version: version.version,
    transcript: version.transcript,
    transcript_json:
      version.transcriptData && typeof version.transcriptData === "object"
        ? (version.transcriptData as Record<string, unknown>)
        : null,
    is_final: version.isFinal,
    created_at: version.createdAt.toISOString(),
    updated_at: version.updatedAt.toISOString(),
  };
}

function formatSSE(event: string, payload: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export async function POST(request: NextRequest) {
  const authSession = await getServerSession();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));

  if ((body as { intent?: string }).intent === "script") {
    try {
      const parsed = scriptGenerationSchema.parse(body);
      const membership = await getMembershipForUser(
        authSession.user.id,
        authSession.user.organizationId ?? undefined,
      );

      if (membership.suspended) {
        return NextResponse.json(
          { error: "Your account is suspended. Contact your school admin for assistance.", code: "MEMBER_SUSPENDED" },
          { status: 403 },
        );
      }

      const targetSession = parsed.session_id
        ? await prisma.speechCoachSession.findFirst({
            where: {
              id: parsed.session_id,
              userId: authSession.user.id,
              organizationId: membership.organizationId,
            },
            select: {
              id: true,
              cluster: true,
              jobRole: true,
              started: true,
            },
          })
        : null;

      if (parsed.session_id && !targetSession) {
        return NextResponse.json(
          { error: "Session not found or access denied." },
          { status: 404 },
        );
      }

      if (targetSession?.started) {
        return NextResponse.json(
          {
            error:
              "Session has already started. Generate a new session to create more transcript versions.",
          },
          { status: 409 },
        );
      }

      const cluster = parsed.cluster ?? targetSession?.cluster ?? null;
      const role = parsed.role ?? targetSession?.jobRole ?? null;

      if (!cluster || !role) {
        return NextResponse.json(
          {
            error:
              "Provide cluster and role or a valid session_id with cluster/job_role metadata.",
          },
          { status: 400 },
        );
      }

      const allowedRoles = CAREER_CLUSTER_ROLES[cluster] ?? [];
      if (allowedRoles.length && !allowedRoles.includes(role)) {
        return NextResponse.json(
          {
            error: `Role must be one of the supported titles for ${cluster}.`,
            allowedRoles,
          },
          { status: 400 },
        );
      }

      if (targetSession && parsed.create_new_version) {
        const existingVersionCount =
          await prisma.speechCoachSessionTranscript.count({
            where: { sessionId: targetSession.id },
          });
        if (existingVersionCount >= MAX_TRANSCRIPT_VERSIONS) {
          return NextResponse.json(
            {
              error: `Transcript version limit reached (${MAX_TRANSCRIPT_VERSIONS}/${MAX_TRANSCRIPT_VERSIONS}).`,
            },
            { status: 409 },
          );
        }
      }

      const encoder = new TextEncoder();
      const scriptStream = new ReadableStream<Uint8Array>({
        start(controller) {
          const send = (event: string, payload: unknown) => {
            controller.enqueue(encoder.encode(formatSSE(event, payload)));
          };

          const close = () => {
            try {
              controller.close();
            } catch {
              // stream already closed/cancelled
            }
          };

          const run = async () => {
            try {
              const openai = getOpenAIClient();
              if (!openai) {
                throw new Error("OpenAI API key not configured.");
              }

              send("script_started", {
                intent: "script",
                session_id: targetSession?.id ?? null,
                cluster,
                role,
                durationMinutes: parsed.durationMinutes,
                difficulty: parsed.difficulty,
              });

              const difficultyProfile = DIFFICULTY_PROFILES[parsed.difficulty];
              const streamParams: Record<string, unknown> = {
                model: RESPONSES_MODEL,
                max_output_tokens: 220,
                input: [
                  toInputMessage(
                    "system",
                    `You are MyThorneAI's neurodiversity-friendly voice coach. Draft ${difficultyProfile.gradeLabel} reading-level speaking scripts. Keep grammar, spelling, and punctuation correct. Keep the script to the requested duration (default ~1 minute when read aloud). Return only markdown text.`,
                  ),
                  toInputMessage(
                    "user",
                    buildUserPrompt({
                      cluster,
                      role,
                      durationMinutes: parsed.durationMinutes,
                      difficulty: parsed.difficulty,
                    }),
                  ),
                ],
              };

              if (RESPONSES_MODEL.startsWith("gpt-5")) {
                streamParams.reasoning = { effort: "minimal" };
              }

              const authUserId = authSession.user?.id;
              let script = await withStreamingLLMSpan(
                {
                  system: "openai",
                  model: RESPONSES_MODEL,
                  operation: "chat",
                  tenantId: membership.organizationId,
                  userId: authUserId,
                  promptTemplate: "speech.transcript.script",
                  maxTokens: 220,
                  sourceModule: SOURCE_MODULES.SPEECH_COACH,
                  sourceType: "speech_coach_session",
                  sourceId: targetSession?.id ?? undefined,
                },
                async (span) => {
                  const responseStream = openai.responses.stream(
                    streamParams as Parameters<typeof openai.responses.stream>[0],
                  );

                  let accumulated = "";
                  for await (const event of responseStream) {
                    if (
                      event.type === "response.output_text.delta" &&
                      typeof event.delta === "string" &&
                      event.delta.length > 0
                    ) {
                      accumulated += event.delta;
                      send("script_delta", { delta: event.delta });
                    } else if (event.type === "error") {
                      const message =
                        (event as { error?: { message?: string } }).error
                          ?.message ?? "Script generation failed.";
                      throw new Error(message);
                    }
                  }

                  const final = await responseStream.finalResponse();
                  span.setUsage({
                    inputTokens: final.usage?.input_tokens,
                    outputTokens: final.usage?.output_tokens,
                    finishReason: final.incomplete_details?.reason ?? final.status,
                    model: final.model,
                  });
                  return accumulated;
                },
              );

              script = script.trim();
              if (!script) {
                throw new Error("Failed to generate speaking script.");
              }

              let transcriptVersionsPayload: {
                success: boolean;
                message: string;
                session_id: string;
                active_version_id: string | null;
                max_versions: number;
                remaining_versions: number;
                data: ReturnType<typeof serializeTranscriptVersion>[];
              } | null = null;

              if (targetSession) {
                await prisma.speechCoachSession.update({
                  where: { id: targetSession.id },
                  data: {
                    script,
                  },
                });
              }

              if (targetSession && parsed.create_new_version) {
                const existingVersions =
                  await prisma.speechCoachSessionTranscript.findMany({
                    where: { sessionId: targetSession.id },
                    orderBy: { version: "asc" },
                  });

                if (existingVersions.length >= MAX_TRANSCRIPT_VERSIONS) {
                  throw new Error(
                    `Transcript version limit reached (${MAX_TRANSCRIPT_VERSIONS}/${MAX_TRANSCRIPT_VERSIONS}).`,
                  );
                }

                const createdVersion =
                  await prisma.speechCoachSessionTranscript.create({
                    data: {
                      sessionId: targetSession.id,
                      version: existingVersions.length + 1,
                      transcript: null,
                      transcriptData: {} as Prisma.InputJsonValue,
                      isFinal: false,
                    },
                  });

                const versions =
                  await prisma.speechCoachSessionTranscript.findMany({
                    where: { sessionId: targetSession.id },
                    orderBy: { version: "asc" },
                  });

                await prisma.speechCoachSession.update({
                  where: { id: targetSession.id },
                  data: {
                    transcript: createdVersion.transcript,
                  },
                });

                transcriptVersionsPayload = {
                  success: true,
                  message: "Transcript version created",
                  session_id: targetSession.id,
                  active_version_id: createdVersion.id,
                  max_versions: MAX_TRANSCRIPT_VERSIONS,
                  remaining_versions: Math.max(
                    0,
                    MAX_TRANSCRIPT_VERSIONS - versions.length,
                  ),
                  data: versions.map(serializeTranscriptVersion),
                };
              }

              send("script_complete", {
                intent: "script",
                session_id: targetSession?.id ?? null,
                cluster,
                role,
                durationMinutes: parsed.durationMinutes,
                generatedAt: new Date().toISOString(),
                script,
                transcript_versions: transcriptVersionsPayload,
              });
              send("done", { ok: true });
            } catch (error) {
              const message =
                error instanceof Error
                  ? error.message
                  : "Unable to generate a speaking prompt at this time.";
              send("error", { message });
            } finally {
              close();
            }
          };

          void run();
        },
      });

      return new Response(scriptStream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        },
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          {
            error: "Invalid payload.",
            details: error.flatten(),
          },
          { status: 400 },
        );
      }

      return apiErrorResponse(error, {
        fallbackMessage: "Unable to generate a speaking prompt at this time.",
        logTag: "[api/speech/transcript][script]",
        rateLimitMessage:
          "OpenAI rate limit reached. Please retry in a moment.",
      });
    }
  }

  const parsed = transcriptMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const membership = await getMembershipForUser(
      authSession.user.id,
      authSession.user.organizationId ?? undefined,
    );

    const session = await prisma.speechCoachSession.findFirst({
      where: {
        id: parsed.data.session_id,
        userId: authSession.user.id,
        organizationId: membership.organizationId,
      },
      select: {
        id: true,
        started: true,
      },
    });

    if (!session) {
      return NextResponse.json(
        { error: "Session not found or access denied." },
        { status: 404 },
      );
    }

    if (session.started) {
      return NextResponse.json(
        {
          error:
            "Session has already started. Transcript drafts can only be edited before analysis starts.",
        },
        { status: 409 },
      );
    }

    const transcriptPayload = normalizeTranscriptPayload(
      parsed.data.transcript_json,
    );
    const transcriptText = extractFullTranscript(transcriptPayload) || null;
    const existingVersions = await prisma.speechCoachSessionTranscript.findMany(
      {
        where: { sessionId: session.id },
        orderBy: { version: "asc" },
      },
    );
    const latestVersion = existingVersions[existingVersions.length - 1] ?? null;

    if (latestVersion && !latestVersion.isFinal) {
      await prisma.speechCoachSessionTranscript.update({
        where: { id: latestVersion.id },
        data: {
          transcript: transcriptText,
          transcriptData: transcriptPayload as Prisma.InputJsonValue,
        },
      });
    } else if (!latestVersion) {
      return NextResponse.json(
        {
          error:
            "No transcript version exists yet. Generate a script first to create version 1.",
        },
        { status: 409 },
      );
    } else {
      return NextResponse.json(
        {
          error:
            "Active transcript version is finalized. Generate a script to create the next version.",
        },
        { status: 409 },
      );
    }

    const versions = await prisma.speechCoachSessionTranscript.findMany({
      where: { sessionId: session.id },
      orderBy: { version: "asc" },
    });

    const activeVersion = versions[versions.length - 1] ?? null;
    await prisma.speechCoachSession.update({
      where: { id: session.id },
      data: {
        transcript: activeVersion?.transcript ?? null,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Transcript draft saved",
      session_id: session.id,
      active_version_id: activeVersion?.id ?? null,
      max_versions: MAX_TRANSCRIPT_VERSIONS,
      remaining_versions: Math.max(
        0,
        MAX_TRANSCRIPT_VERSIONS - versions.length,
      ),
      data: versions.map(serializeTranscriptVersion),
    });
  } catch (error) {
    logger.error({ error: String(error) }, "[api/speech/transcript][transcript]");
    return NextResponse.json(
      { error: "Failed to save transcript version." },
      { status: 500 },
    );
  }
}

export function GET() {
  return NextResponse.json({
    message:
      "POST /api/speech/transcript with intent='script' returns an SSE stream (script_started, script_delta, script_complete, error). Transcript save uses session_id/transcript_json to persist the active draft version.",
  });
}
