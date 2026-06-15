import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { uploadAudioToR2, uploadTranscriptToR2 } from "@/lib/r2-client";
import { logger } from "@/lib/logger";

const slideTimestampSchema = z.array(
  z.object({ slide_number: z.number().int().positive(), offset_ms: z.number().nonnegative() }),
);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Read sample rate (Hz) and duration (s) from a WAV (RIFF) buffer header
 * without decoding the full audio. Walks the RIFF chunk list so it survives
 * optional LIST/INFO chunks between `fmt ` and `data`.
 *
 * Returns null for both fields if the buffer isn't a valid WAV (e.g.
 * client uploaded mp3/webm). That's fine — server-side decoders downstream
 * will still populate metadata; we just leave the DB columns null.
 */
function readWavHeader(
  buf: Buffer,
): { sampleRate: number; duration: number } | null {
  // Wrap the whole parse in try/catch — a truncated or malformed file can
  // surface as a RangeError from readUInt32LE if a chunk header lands at
  // the very end of the buffer without its 16-byte fmt payload following.
  // We promise "null on bad input", never throw, so the outer POST handler
  // doesn't return 500 just because metadata extraction failed.
  try {
    if (buf.length < 44) return null;
    if (buf.toString("ascii", 0, 4) !== "RIFF") return null;
    if (buf.toString("ascii", 8, 12) !== "WAVE") return null;

    let sampleRate = 0;
    let byteRate = 0;
    let dataSize = 0;
    let offset = 12;
    while (offset + 8 <= buf.length) {
      const chunkId = buf.toString("ascii", offset, offset + 4);
      const chunkSize = buf.readUInt32LE(offset + 4);
      if (chunkId === "fmt ") {
        // fmt body must contain at least sampleRate (offset+12..15) and
        // byteRate (offset+16..19). Skip the chunk gracefully when it doesn't.
        if (offset + 20 > buf.length) return null;
        sampleRate = buf.readUInt32LE(offset + 12);
        byteRate = buf.readUInt32LE(offset + 16);
      } else if (chunkId === "data") {
        dataSize = chunkSize;
        break;
      }
      offset += 8 + chunkSize;
    }
    if (!sampleRate || !byteRate || !dataSize) return null;
    return { sampleRate, duration: dataSize / byteRate };
  } catch {
    return null;
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await context.params;
    const userId = session.user.id;

    const speechSession = await prisma.speechCoachSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true, organizationId: true },
    });
    if (!speechSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const formData = await request.formData();
    const audioFile = formData.get("audio_file");
    const transcriptJsonStr = formData.get("transcript_json");
    const slideTimestampsStr = formData.get("slide_timestamps");

    let slideTimestamps: z.infer<typeof slideTimestampSchema> | null = null;
    if (slideTimestampsStr && typeof slideTimestampsStr === "string") {
      try {
        const parsed = slideTimestampSchema.safeParse(JSON.parse(slideTimestampsStr));
        if (parsed.success) {
          slideTimestamps = parsed.data;
        } else {
          logger.warn({ sessionId, issues: parsed.error.issues }, "[speech/upload] invalid slideTimestamps, ignoring");
        }
      } catch {
        logger.warn({ sessionId }, "[speech/upload] failed to parse slideTimestamps JSON, ignoring");
      }
    }

    if (!audioFile || !(audioFile instanceof Blob)) {
      return NextResponse.json({ error: "audio_file is required" }, { status: 400 });
    }

    const contentType = audioFile.type || "audio/wav";
    const audioBuffer = Buffer.from(await audioFile.arrayBuffer());

    // Parse WAV header for duration + sample rate. Non-WAV → both null,
    // which leaves the DB columns null (downstream analyzer will fill).
    const audioMeta = readWavHeader(audioBuffer);

    const audioFileKey = await uploadAudioToR2(
      audioBuffer,
      userId,
      sessionId,
      contentType,
      0, // duration unknown at upload time
    );

    let transcriptFileKey: string | null = null;
    let fullTranscript: string | null = null;

    if (transcriptJsonStr && typeof transcriptJsonStr === "string") {
      try {
        const transcriptPayload = JSON.parse(transcriptJsonStr) as Record<string, unknown>;
        transcriptFileKey = await uploadTranscriptToR2(transcriptPayload, userId, sessionId);

        // Extract full transcript text to store on session
        const words = Array.isArray(transcriptPayload.words)
          ? (transcriptPayload.words as Array<{ word?: string; punctuated_word?: string }>)
          : [];
        fullTranscript = words
          .map((w) => w.punctuated_word ?? w.word ?? "")
          .filter(Boolean)
          .join(" ")
          .trim() || (transcriptPayload.fullTranscript as string | undefined) || null;

        const wordCount = fullTranscript ? fullTranscript.split(/\s+/).filter(Boolean).length : 0;
        if (wordCount < 3) {
          return NextResponse.json(
            { error: "We couldn't detect any speech in your recording. Please check your microphone and try again." },
            { status: 422 },
          );
        }

        // Persist transcript version to DB
        const existing = await prisma.speechCoachSessionTranscript.findMany({
          where: { sessionId },
          select: { id: true, version: true, isFinal: true },
          orderBy: { version: "desc" },
        });

        const latest = existing[0];
        if (latest && !latest.isFinal) {
          await prisma.speechCoachSessionTranscript.update({
            where: { id: latest.id },
            data: {
              transcript: fullTranscript,
              transcriptData: transcriptPayload as never,
              isFinal: true,
            },
          });
        } else if (existing.length < 3) {
          await prisma.speechCoachSessionTranscript.create({
            data: {
              sessionId,
              version: (latest?.version ?? 0) + 1,
              transcript: fullTranscript,
              transcriptData: transcriptPayload as never,
              isFinal: true,
            },
          });
        }
      } catch (transcriptErr) {
        logger.warn({ err: transcriptErr, sessionId }, "[speech/upload] transcript upload failed, continuing without");
      }
    }

    await prisma.speechCoachSession.update({
      where: { id: sessionId },
      data: {
        audioFileKey,
        audioFormat: contentType,
        audioSize: audioBuffer.length,
        sampleRate: audioMeta?.sampleRate ?? undefined,
        duration: audioMeta ? Math.round(audioMeta.duration) : undefined,
        transcriptFileKey: transcriptFileKey ?? undefined,
        transcript: fullTranscript ?? undefined,
        slideTimestamps: slideTimestamps ?? undefined,
      },
    });

    return NextResponse.json({
      success: true,
      audio_file_key: audioFileKey,
      transcript_file_key: transcriptFileKey,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to upload audio.",
      logTag: "[api/speech/sessions/:sessionId/upload][POST]",
    });
  }
}
