import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import type { Readable } from "node:stream";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

type R2Config = {
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  accountId: string;
  publicUrl?: string;
};

let cachedConfig: R2Config | null | undefined;
let r2Client: S3Client | null = null;

function resolveR2Config(): R2Config | null {
  if (cachedConfig !== undefined) {
    return cachedConfig;
  }

  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME;
  const accountId = process.env.R2_ACCOUNT_ID;

  if (!accessKeyId || !secretAccessKey || !bucketName || !accountId) {
    cachedConfig = null;
    return null;
  }

  cachedConfig = {
    accessKeyId,
    secretAccessKey,
    bucketName,
    accountId,
    publicUrl: process.env.R2_PUBLIC_URL,
  };

  return cachedConfig;
}

function requireR2Config(): R2Config {
  const config = resolveR2Config();
  if (!config) {
    const missing: string[] = [];
    if (!process.env.R2_ACCESS_KEY_ID) missing.push("R2_ACCESS_KEY_ID");
    if (!process.env.R2_SECRET_ACCESS_KEY) missing.push("R2_SECRET_ACCESS_KEY");
    if (!process.env.R2_BUCKET_NAME) missing.push("R2_BUCKET_NAME");
    if (!process.env.R2_ACCOUNT_ID) missing.push("R2_ACCOUNT_ID");
    throw new Error(
      `R2 configuration is incomplete. Missing: ${missing.join(", ")}.`,
    );
  }
  return config;
}

export function isR2Configured(): boolean {
  return resolveR2Config() !== null;
}

export function getR2Client(): S3Client | null {
  const config = resolveR2Config();
  if (!config) {
    return null;
  }

  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  return r2Client;
}

export function getR2BucketName(): string | null {
  return resolveR2Config()?.bucketName ?? null;
}

function requireR2Client(): S3Client {
  const client = getR2Client();
  if (!client) {
    throw new Error("R2 client is not configured.");
  }
  return client;
}

export async function downloadBufferFromR2(key: string): Promise<Buffer> {
  const config = requireR2Config();
  const client = requireR2Client();
  const res = await client.send(new GetObjectCommand({ Bucket: config.bucketName, Key: key }));
  if (!res.Body) throw new Error(`R2 object not found: ${key}`);
  // Works for both Node Readable and Web ReadableStream
  if (typeof (res.Body as { transformToByteArray?: unknown }).transformToByteArray === "function") {
    const bytes = await (res.Body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray();
    return Buffer.from(bytes);
  }
  const chunks: Buffer[] = [];
  for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/**
 * Get file extension from content type
 * @param contentType - MIME type of the audio file
 * @returns string - File extension
 */
function getAudioFileExtension(contentType: string): string {
  // Focus on WAV format as primary audio format for coaching sessions
  const typeMap: { [key: string]: string } = {
    "audio/wav": "wav",
    "audio/wave": "wav",
    "audio/x-wav": "wav",
    "audio/webm": "webm",
    "audio/webm;codecs=opus": "webm",
  };

  // Clean up content type (remove codecs and other parameters)
  const baseType = contentType.split(";")[0].trim().toLowerCase();

  // Always default to wav since that's our primary format now
  return typeMap[baseType] || "wav";
}

/**
 * Get filename from content type
 * @param contentType - MIME type of the audio file
 * @returns string - Filename with extension
 */
function getAudioFilename(contentType: string): string {
  const extension = getAudioFileExtension(contentType);
  return `audio.${extension}`;
}

/**
 * Upload audio file to R2 bucket
 * @param audioBuffer - Audio file buffer
 * @param userId - User ID for directory structure
 * @param sessionId - Session ID for directory structure
 * @param contentType - MIME type of the audio file
 * @returns Promise<string> - The uploaded file key/path
 */
export async function uploadAudioToR2(
  audioBuffer: Buffer,
  userId: string,
  sessionId: string,
  contentType: string = "audio/wav",
  duration: number
): Promise<string> {
  const config = requireR2Config();
  const client = requireR2Client();

  // Get proper file extension and filename based on content type
  const filename = getAudioFilename(contentType);
  const key = `coaching-sessions/${userId}/${sessionId}/${filename}`;

  const command = new PutObjectCommand({
    Bucket: config.bucketName,
    Key: key,
    Body: audioBuffer,
    ContentType: contentType,
    ContentDisposition: `attachment; filename="${filename}"`,
    CacheControl: "public, max-age=31536000", // 1 year
    Metadata: {
      "original-content-type": contentType,
      "upload-timestamp": new Date().toISOString(),
      "original-filename": filename,
      duration: `${duration.toString()} s`,
    },
  });

  await client.send(command);
  return key;
}

/**
 * Generate public URL for R2 object (if bucket is public)
 * @param key - Object key in R2 bucket
 * @returns string - Public URL
 */
export function getR2PublicUrl(key: string): string {
  const config = requireR2Config();
  if (config.publicUrl) {
    return `${config.publicUrl}/${key}`;
  }
  // Fallback to R2 endpoint URL (requires bucket to be public)
  return `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucketName}/${key}`;
}

/**
 * Upload transcript data to R2 as JSON
 * @param transcriptData - Transcript data with timestamps
 * @param userId - User ID for directory structure
 * @param sessionId - Session ID for directory structure
 * @returns Promise<string> - The uploaded file key/path
 */
export async function uploadTranscriptToR2(
  transcriptData: Record<string, unknown>,
  userId: string,
  sessionId: string
): Promise<string> {
  const config = requireR2Config();
  const client = requireR2Client();
  const key = `coaching-sessions/${userId}/${sessionId}/transcript.json`;
  const buffer = Buffer.from(JSON.stringify(transcriptData, null, 2));

  const command = new PutObjectCommand({
    Bucket: config.bucketName,
    Key: key,
    Body: buffer,
    ContentType: "application/json",
    CacheControl: "public, max-age=31536000", // 1 year
  });

  await client.send(command);
  return key;
}

export async function uploadSlidesToR2(
  fileBuffer: Buffer,
  userId: string,
  sessionId: string,
  contentType: string,
): Promise<string> {
  const config = requireR2Config();
  const client = requireR2Client();

  const filename = "slides.pdf";
  const key = `coaching-sessions/${userId}/${sessionId}/${filename}`;

  await client.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: fileBuffer,
      ContentType: contentType,
      ContentDisposition: `attachment; filename="${filename}"`,
      Metadata: {
        "upload-timestamp": new Date().toISOString(),
      },
    }),
  );

  return key;
}

/**
 * Generate a signed URL for accessing R2 objects
 * @param key - Object key in R2 bucket
 * @param expiresIn - URL expiration time in seconds (default: 1 hour)
 * @returns Promise<string> - Signed URL
 */
export async function getSignedR2Url(
  key: string,
  expiresIn: number = 3600
): Promise<string> {
  const config = requireR2Config();
  const client = requireR2Client();
  const command = new GetObjectCommand({
    Bucket: config.bucketName,
    Key: key,
  });

  return await getSignedUrl(client, command, { expiresIn });
}

/**
 * Fetch and parse transcript data from R2
 * @param key - Object key in R2 bucket
 * @returns Promise<StoredTranscriptData> - Parsed transcript data
 */
export async function fetchTranscriptFromR2(
  key: string
): Promise<Record<string, unknown>> {
  const config = requireR2Config();
  const client = requireR2Client();
  const command = new GetObjectCommand({
    Bucket: config.bucketName,
    Key: key,
  });

  const response = await client.send(command);

  if (!response.Body) {
    throw new Error("No transcript data found");
  }

  // Convert stream to string
  const streamToString = async (
    stream: Readable | ReadableStream<Uint8Array> | Blob
  ): Promise<string> => {
    if (stream instanceof Blob) {
      return stream.text();
    }

    const chunks: Buffer[] = [];
    for await (const chunk of stream as AsyncIterable<Uint8Array | Buffer>) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString("utf-8");
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const transcriptText = await streamToString(response.Body as any);
  return JSON.parse(transcriptText);
}

/**
 * Delete an object from R2 bucket
 * @param key - Object key in R2 bucket
 * @returns Promise<void>
 */
export async function deleteFromR2(key: string) {
  const config = requireR2Config();
  const client = requireR2Client();
  const command = new DeleteObjectCommand({
    Bucket: config.bucketName,
    Key: key,
  });
  await client.send(command);
}
