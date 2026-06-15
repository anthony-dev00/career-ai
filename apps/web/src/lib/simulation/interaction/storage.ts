import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import type { Readable } from "node:stream";

import { getR2BucketName, getR2Client, getSignedR2Url } from "@/lib/r2-client";

function encodeAudioKey(key: string) {
  return Buffer.from(key, "utf-8").toString("base64url");
}

export function buildInteractionAudioProxyUrl(key: string) {
  const encoded = encodeAudioKey(key);
  return `/voice/v1/work-simulations/interaction-scenes/audio/${encoded}`;
}

const audioPrefix =
  process.env.INTERACTION_AUDIO_PREFIX ?? "interaction-sessions";

export const INTERACTION_AUDIO_PREFIX = audioPrefix;

function requireR2() {
  const client = getR2Client();
  const bucketName = getR2BucketName();
  if (!client || !bucketName) {
    throw new Error("R2 client is not configured for audio uploads.");
  }
  return { client, bucketName };
}

export function resolveInteractionStorageBasePath({
  sessionId,
  basePath,
  pathSegments,
}: {
  sessionId: string;
  basePath?: string;
  pathSegments?: string[];
}) {
  if (basePath) {
    return basePath.replace(/\/+$/, "");
  }
  if (Array.isArray(pathSegments) && pathSegments.length) {
    return pathSegments.filter(Boolean).join("/");
  }
  return `${audioPrefix}/${sessionId}`;
}

interface UploadAudioParams {
  sessionId: string;
  speaker: "agent" | "user" | "hint";
  sequence: number;
  buffer: Buffer;
  contentType: string;
  /**
   * Explicit storage base path. When supplied, overrides pathSegments.
   */
  basePath?: string;
  /**
   * Optional path segments to override the default storage structure.
   * When provided, the resulting key will be `${segments.join("/")}/${fileName}`.
   */
  pathSegments?: string[];
  /**
   * Optional explicit filename (without path). When omitted a random name is generated.
   */
  fileName?: string;
}

export interface UploadedAudioReference {
  basePath: string;
  key: string;
  url: string;
  signedUrl: string;
}

export async function uploadInteractionAudio({
  sessionId,
  speaker,
  sequence,
  buffer,
  contentType,
  basePath,
  pathSegments,
  fileName,
}: UploadAudioParams): Promise<UploadedAudioReference> {
  const { client, bucketName } = requireR2();

  const extension = resolveExtension(contentType);
  const resolvedFileName =
    fileName ??
    `${speaker}-${sequence}-${randomUUID()}${extension ? `.${extension}` : ""}`;

  const resolvedBasePath = resolveInteractionStorageBasePath({
    sessionId,
    basePath,
    pathSegments,
  });

  const key = `${resolvedBasePath}/${resolvedFileName}`;

  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    }),
  );

  const signedUrl = await getSignedR2Url(key, 60 * 60);
  const proxyUrl = buildInteractionAudioProxyUrl(key);

  return {
    basePath: resolvedBasePath,
    key,
    url: proxyUrl,
    signedUrl,
  };
}

function resolveExtension(contentType: string | undefined) {
  if (!contentType) {
    return "";
  }
  if (contentType.includes("mpeg")) {
    return "mp3";
  }
  if (contentType.includes("webm")) {
    return "webm";
  }
  if (contentType.includes("ogg")) {
    return "ogg";
  }
  if (contentType.includes("wav")) {
    return "wav";
  }
  return "";
}

interface TranscriptEntry {
  role: "user" | "assistant";
  content: string;
  turnSequence: number;
  timestamp: number;
  audioUrl?: string;
  audioKey?: string;
  voiceId?: string;
}

interface PersistTranscriptParams {
  basePath: string;
  sessionId: string;
  history: TranscriptEntry[];
}

export interface InteractionTurnWord {
  text: string;
  punctuatedText: string | null;
  startSec: number;
  endSec: number;
  confidence: number | null;
  speaker: number | string | null;
}

export interface InteractionTurnWordsPayload {
  sessionId: string;
  turnId: string;
  sequence: number;
  transcript: string;
  confidence: number | null;
  capturedAt: string;
  words: InteractionTurnWord[];
}

export async function persistInteractionTranscript({
  basePath,
  sessionId,
  history,
}: PersistTranscriptParams) {
  const { client, bucketName } = requireR2();

  const key = `${basePath}/transcript.json`;
  const payload = {
    sessionId,
    updatedAt: new Date().toISOString(),
    turns: history
      .slice()
      .sort(
        (a, b) => a.timestamp - b.timestamp || a.turnSequence - b.turnSequence,
      ),
  };

  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: Buffer.from(JSON.stringify(payload, null, 2), "utf-8"),
      ContentType: "application/json",
    }),
  );

  return { key };
}

interface PersistTurnWordsParams {
  basePath: string;
  sessionId: string;
  turnId: string;
  sequence: number;
  transcript: string;
  confidence: number | null;
  words: InteractionTurnWord[];
}

export async function persistInteractionTurnWords({
  basePath,
  sessionId,
  turnId,
  sequence,
  transcript,
  confidence,
  words,
}: PersistTurnWordsParams) {
  const { client, bucketName } = requireR2();
  const payload: InteractionTurnWordsPayload = {
    sessionId,
    turnId,
    sequence,
    transcript,
    confidence,
    capturedAt: new Date().toISOString(),
    words,
  };
  const body = JSON.stringify(payload, null, 2);
  const sha256 = createHash("sha256").update(body).digest("hex");
  const key = `${basePath}/turn-words/${String(sequence).padStart(3, "0")}-${turnId}.json`;

  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: Buffer.from(body, "utf-8"),
      ContentType: "application/json",
      Metadata: {
        sha256,
        turn_id: turnId,
        sequence: String(sequence),
      },
    }),
  );

  return { key, sha256 };
}

async function bodyToText(
  body: Readable | ReadableStream<Uint8Array> | Blob | null | undefined,
) {
  if (!body) {
    return "";
  }
  if (body instanceof Blob) {
    return body.text();
  }

  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | Buffer>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf-8");
}

export async function fetchInteractionTurnWords(key: string) {
  const { client, bucketName } = requireR2();
  const response = await client.send(
    new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    }),
  );

  const text = await bodyToText(
    response.Body as Readable | ReadableStream<Uint8Array> | Blob | null,
  );
  if (!text.trim()) {
    return null;
  }

  return JSON.parse(text) as InteractionTurnWordsPayload;
}

export async function deleteInteractionStoragePrefix(basePath: string) {
  const { client, bucketName } = requireR2();

  const prefix = basePath.replace(/\/+$/, "");
  let continuationToken: string | undefined;

  do {
    const list = await client.send(
      new ListObjectsV2Command({
        Bucket: bucketName,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );

    const objects = list.Contents?.map((item) => ({ Key: item.Key! })) ?? [];
    if (objects.length) {
      await client.send(
        new DeleteObjectsCommand({
          Bucket: bucketName,
          Delete: { Objects: objects },
        }),
      );
    }

    continuationToken = list.IsTruncated ? list.NextContinuationToken : undefined;
  } while (continuationToken);
}
