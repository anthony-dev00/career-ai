import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GetObjectCommand } from "@aws-sdk/client-s3";

import { getServerSession } from "@/lib/auth/server";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getR2Client, getR2BucketName } from "@/lib/r2-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// We call the Mastra AI service directly for feature extraction + LLM steps,
// mirroring what the Python /sound/analyze endpoint did.
// ---------------------------------------------------------------------------

function resolveMastraBaseUrl() {
  return (
    process.env.AI_SERVICE_URL ||
    process.env.AI_SERVER_URL ||
    process.env.MASTRA_BASE_URL ||
    "http://localhost:4111"
  ).replace(/\/+$/, "");
}

const requestSchema = z.object({
  audio_keys: z.array(z.string()).min(1),
  words: z.array(z.record(z.unknown())).optional().nullable(),
  preferences: z.record(z.unknown()).optional().nullable(),
});

interface ScoreDimension {
  key: string;
  label: string;
  score: number;
  grade: string;
  rationale?: string | null;
  metrics: Array<Record<string, unknown>>;
}

// ---------------------------------------------------------------------------
// Audio helpers
// ---------------------------------------------------------------------------

async function downloadR2Key(key: string): Promise<Buffer> {
  const client = getR2Client();
  const bucket = getR2BucketName();
  if (!client || !bucket) throw new Error("R2 is not configured");
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!res.Body) throw new Error(`R2 object not found: ${key}`);
  const bytes = await res.Body.transformToByteArray();
  return Buffer.from(bytes);
}

function concatWavBuffers(buffers: Buffer[]): Buffer {
  // Simple concatenation: strip headers from all but first, append PCM data.
  // All segments are normalized to 16kHz mono by the Python /speech/features call,
  // so headers should match. We just copy raw bytes after the 44-byte WAV header.
  if (buffers.length === 1) return buffers[0];
  const WAV_HEADER_SIZE = 44;
  const first = buffers[0];
  const pcmParts: Buffer[] = [first.subarray(WAV_HEADER_SIZE)];
  for (let i = 1; i < buffers.length; i++) {
    pcmParts.push(buffers[i].subarray(WAV_HEADER_SIZE));
  }
  const totalPcm = Buffer.concat(pcmParts);
  const out = Buffer.alloc(WAV_HEADER_SIZE + totalPcm.length);
  first.copy(out, 0, 0, WAV_HEADER_SIZE); // copy header from first
  // Update data chunk size in header (bytes 40-43) and RIFF size (bytes 4-7)
  out.writeUInt32LE(totalPcm.length, 40);
  out.writeUInt32LE(36 + totalPcm.length, 4);
  totalPcm.copy(out, WAV_HEADER_SIZE);
  return out;
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request", details: parsed.error.flatten() }, { status: 400 });
    }

    const { audio_keys, words = [], preferences = {} } = parsed.data;

    const userPrefix = `coaching-sessions/${session.user.id}/`;
    const unauthorized = audio_keys.find((k) => !k.startsWith(userPrefix));
    if (unauthorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // 1. Download and concatenate audio segments from R2
    const segments = await Promise.all(audio_keys.map(downloadR2Key));
    const mergedAudio = concatWavBuffers(segments);

    // 2. POST to Python /speech/features microservice for acoustic feature extraction
    const serviceUrl = (
      process.env.AI_INTERNAL_URL ||
      process.env.SERVICE_INTERNAL_URL ||
      "http://localhost:8000"
    ).replace(/\/+$/, "");

    const form = new FormData();
    form.append("audio_file", new Blob([mergedAudio.buffer as ArrayBuffer], { type: "audio/wav" }), "audio.wav");
    if (words && words.length > 0) {
      form.append("words_json", JSON.stringify(words));
    }

    const featuresRes = await fetch(`${serviceUrl}/speech/features`, {
      method: "POST",
      headers: { "x-internal-secret": process.env.INTERNAL_SECRET ?? "" },
      body: form,
    });

    if (!featuresRes.ok) {
      const text = await featuresRes.text().catch(() => "");
      return NextResponse.json(
        { error: `Feature extraction failed: ${featuresRes.status} ${text}` },
        { status: 502 },
      );
    }

    const features = (await featuresRes.json()) as Record<string, unknown>;

    // 3. Call Mastra LLM steps via its HTTP API
    const mastraBase = resolveMastraBaseUrl();

    const transcriptText = (preferences as Record<string, unknown>)?.full_transcript as string
      ?? (words ?? []).map((w) => (w as Record<string, unknown>).word ?? "").join(" ");

    // Run coach + structure LLM steps via the Mastra AI service
    const llmRes = await fetch(`${mastraBase}/api/sound/analyze-llm`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-secret": process.env.INTERNAL_SECRET ?? "",
      },
      body: JSON.stringify({
        transcript: transcriptText,
        words,
        features,
        preferences,
        userId: session.user.id,
        organizationId: session.user.organizationId ?? null,
      }),
    }).catch(() => null);

    let coachReport: Record<string, unknown> | null = null;
    let structureResponse: Record<string, unknown> | null = null;

    let enhancedScorecard: ScoreDimension[] = [];
    if (llmRes?.ok) {
      const llmData = (await llmRes.json().catch(() => null)) as { coach?: unknown; structure?: unknown; scorecard?: unknown } | null;
      coachReport = (llmData?.coach as Record<string, unknown> | null) ?? null;
      structureResponse = (llmData?.structure as Record<string, unknown> | null) ?? null;
      enhancedScorecard = Array.isArray(llmData?.scorecard) ? (llmData.scorecard as ScoreDimension[]) : [];
    }
    const overall = enhancedScorecard.length
      ? enhancedScorecard.reduce((s, d) => s + d.score, 0) / enhancedScorecard.length
      : 0;

    return NextResponse.json({
      success: true,
      overall_score: overall,
      summary: (coachReport?.summary as string | undefined) ?? "",
      scorecard: enhancedScorecard,
      report: coachReport,
      structure: structureResponse,
      features,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Sound analysis failed.",
      logTag: "[api/sound/analyze][POST]",
    });
  }
}
