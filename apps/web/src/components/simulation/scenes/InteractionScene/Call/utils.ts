import { publicEnv } from "@/lib/env/public";
import type { ConversationMessage } from "./types";

const AUDIO_PROXY_BASE = "/voice/v1/work-simulations/interaction-scenes/audio";

function getAudioHostSuffix() {
  return publicEnv("NEXT_PUBLIC_R2_AUDIO_HOST_SUFFIX") ?? ".r2.cloudflarestorage.com";
}

function getServiceBase() {
  return (
    publicEnv("NEXT_PUBLIC_SERVICE_URL")?.trim() ||
    publicEnv("NEXT_PUBLIC_BACKEND_URL")?.trim() ||
    ""
  );
}
const RUNTIME_SERVICE_BASE_KEY = "__VOICE_SERVICE_BASE_URL__";

function normalizeHttpBase(raw: string | null | undefined) {
  const value = raw?.trim();
  if (!value) {
    return "";
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "ws:") {
      parsed.protocol = "http:";
    } else if (parsed.protocol === "wss:") {
      parsed.protocol = "https:";
    }
    parsed.pathname = "";
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function getRuntimeServiceBase() {
  if (typeof window === "undefined") {
    return "";
  }
  const runtimeWindow = window as unknown as Record<string, unknown>;
  const runtimeValue = runtimeWindow[RUNTIME_SERVICE_BASE_KEY];
  return typeof runtimeValue === "string" ? runtimeValue : "";
}

export function setRuntimeVoiceServiceBase(raw: string | null | undefined) {
  if (typeof window === "undefined") {
    return;
  }
  const normalized = normalizeHttpBase(raw);
  if (!normalized) {
    return;
  }
  const runtimeWindow = window as unknown as Record<string, unknown>;
  runtimeWindow[RUNTIME_SERVICE_BASE_KEY] = normalized;
}

export function encodeKeyForProxy(key: string) {
  if (typeof window === "undefined") {
    return Buffer.from(key, "utf-8").toString("base64url");
  }
  const encoder = new TextEncoder();
  const bytes = encoder.encode(key);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function resolveAudioUrl(url: string | null | undefined) {
  if (!url) {
    return undefined;
  }
  const serviceBase = normalizeHttpBase(getServiceBase()) || getRuntimeServiceBase();

  const toServiceAudioProxy = (fileKey: string) => {
    if (!serviceBase) {
      return `${AUDIO_PROXY_BASE}/${encodeKeyForProxy(fileKey)}`;
    }
    return new URL(
      `/voice/v1/work-simulations/interaction-scenes/audio/${encodeKeyForProxy(fileKey)}`,
      serviceBase,
    ).toString();
  };

  if (url.startsWith("/voice/v1/")) {
    if (serviceBase) {
      return new URL(url, serviceBase).toString();
    }
    return url;
  }
  if (url.startsWith(`${AUDIO_PROXY_BASE}/`)) {
    if (serviceBase) {
      return new URL(url, serviceBase).toString();
    }
    return url;
  }
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.includes(getAudioHostSuffix())) {
      return url;
    }
    const key = parsed.pathname.replace(/^\/+/, "");
    if (!key) {
      return url;
    }
    return toServiceAudioProxy(decodeURIComponent(key));
  } catch {
    return url;
  }
}

export function buildMessageId(
  speaker: "agent" | "user",
  turnSequence: number,
  timestamp?: number | null,
) {
  return `${speaker}-${turnSequence}-${timestamp ?? 0}`;
}

export function normalizeTimestampMs(raw: number | null | undefined): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    return Date.now();
  }
  if (raw > 1e17) {
    // nanoseconds
    return Math.round(raw / 1e6);
  }
  if (raw > 1e14) {
    // microseconds
    return Math.round(raw / 1e3);
  }
  if (raw > 1e11) {
    // milliseconds
    return Math.round(raw);
  }
  if (raw > 1e9) {
    // seconds
    return Math.round(raw * 1e3);
  }
  return Date.now();
}

export type LiveKitTranscriptionSegment = {
  id: string;
  text: string;
  final: boolean;
  timestamp: number;
};

export function upsertLiveKitTranscriptionSegment(
  currentSegments: Map<string, LiveKitTranscriptionSegment> | undefined,
  incomingSegment: LiveKitTranscriptionSegment,
) {
  const nextSegments = new Map(currentSegments ?? []);
  const existing = nextSegments.get(incomingSegment.id);
  nextSegments.set(incomingSegment.id, {
    ...incomingSegment,
    timestamp: existing?.timestamp ?? incomingSegment.timestamp,
  });

  const orderedSegments = Array.from(nextSegments.values()).sort(
    (a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id),
  );
  const text = orderedSegments
    .map((segment) => segment.text.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
  const isFinal = orderedSegments.every((segment) => segment.final);
  const timestamp = orderedSegments[0]?.timestamp ?? incomingSegment.timestamp;

  return {
    text,
    isFinal,
    timestamp,
    segments: isFinal ? undefined : nextSegments,
  };
}

const speakerSortOrder: Record<ConversationMessage["speaker"], number> = {
  user: 0,
  agent: 1,
};

function compareConversationMessages(
  a: ConversationMessage,
  b: ConversationMessage,
) {
  return (
    a.turnSequence - b.turnSequence ||
    (speakerSortOrder[a.speaker] ?? 99) - (speakerSortOrder[b.speaker] ?? 99) ||
    a.timestamp - b.timestamp ||
    a.id.localeCompare(b.id)
  );
}

export function mergeConversationMessages(
  current: ConversationMessage[],
  incoming: ConversationMessage[],
) {
  const merged = new Map<string, ConversationMessage>();
  const turnSequenceKeyForMessage = (message: ConversationMessage) =>
    `${message.speaker}:${message.turnSequence}`;
  const exactKeyForMessage = (message: ConversationMessage) =>
    message.turnId || turnSequenceKeyForMessage(message);
  const resolveMessageText = (
    existing: ConversationMessage,
    next: ConversationMessage,
  ) => {
    const nextText = next.text?.trim() ?? "";
    const existingText = existing.text?.trim() ?? "";
    if (!nextText.length) {
      return existing.text;
    }
    // Live transcription updates are not guaranteed to be monotonic in length.
    // Always trust the latest streamed payload when either side is live.
    if (existing.isLive || next.isLive) {
      return next.text;
    }
    if (next.turnId) {
      return next.text;
    }
    if (!existingText.length || nextText.length >= existingText.length) {
      return next.text;
    }
    return existing.text;
  };
  const normalizeMessageText = (value: string) =>
    value.replace(/\s+/g, " ").trim().toLowerCase();
  const findCompatibleExistingKey = (message: ConversationMessage) => {
    if (!message.turnId) {
      return null;
    }
    const normalizedIncomingText = normalizeMessageText(message.text ?? "");
    if (!normalizedIncomingText) {
      return null;
    }
    for (const [key, existing] of merged.entries()) {
      if (existing.turnId || existing.speaker !== message.speaker) {
        continue;
      }
      if (Math.abs(existing.turnSequence - message.turnSequence) > 1) {
        continue;
      }
      const normalizedExistingText = normalizeMessageText(existing.text ?? "");
      if (normalizedExistingText && normalizedExistingText === normalizedIncomingText) {
        return key;
      }
    }
    return null;
  };
  const upsert = (message: ConversationMessage) => {
    const sequenceKey = turnSequenceKeyForMessage(message);
    const messageKey =
      (message.turnId && merged.has(message.turnId) ? message.turnId : null) ??
      findCompatibleExistingKey(message) ??
      (merged.has(sequenceKey) ? sequenceKey : null) ??
      exactKeyForMessage(message);
    const existing = merged.get(messageKey);
    if (!existing) {
      merged.set(messageKey, message);
      return;
    }
    const nextKey = message.turnId ?? existing.turnId ?? sequenceKey;
    const next: ConversationMessage = {
      ...existing,
      ...message,
      id: message.turnId ?? existing.turnId ?? existing.id,
      turnId: message.turnId ?? existing.turnId,
      text: resolveMessageText(existing, message),
      audioUrl: message.audioUrl ?? existing.audioUrl,
      voiceId: message.voiceId ?? existing.voiceId,
      timestamp: Math.min(existing.timestamp, message.timestamp),
      isLive: existing.isLive && !message.isLive ? false : message.isLive ?? existing.isLive,
    };
    if (messageKey !== nextKey) {
      merged.delete(messageKey);
    }
    merged.set(nextKey, next);
  };

  current.forEach(upsert);
  incoming.forEach(upsert);

  return Array.from(merged.values()).sort(compareConversationMessages);
}

export function extractTextFromJsonPayload(text: string) {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
    return text;
  }
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const candidateKeys = ["agent_reply", "text", "transcript", "message", "content"];
    for (const key of candidateKeys) {
      const value = parsed[key];
      if (typeof value === "string" && value.trim().length) {
        return value;
      }
    }
  } catch {
    /* ignore parse failures */
  }
  return text;
}

export function sanitizeTranscriptText(text: string | null | undefined) {
  if (!text) {
    return "";
  }
  let cleaned = extractTextFromJsonPayload(text);
  cleaned = cleaned.replace(/!\[[^\]]*]\([^)]*\)/g, " ");
  cleaned = cleaned.replace(/\[([^\]]+)]\([^)]*\)/g, "$1");
  cleaned = cleaned.replace(/`{1,3}([^`]+)`{1,3}/g, "$1");
  cleaned = cleaned.replace(/\*\*([^*]+)\*\*/g, "$1");
  cleaned = cleaned.replace(/__([^_]+)__/g, "$1");
  cleaned = cleaned.replace(/\*([^*]+)\*/g, "$1");
  cleaned = cleaned.replace(/_([^_]+)_/g, "$1");
  cleaned = cleaned.replace(/~~([^~]+)~~/g, "$1");
  cleaned = cleaned.replace(/>{1,3}\s?/g, "");
  cleaned = cleaned.replace(/^[ \t]{0,3}(?:[-*+]|\d+\.)\s+/gm, "");
  cleaned = cleaned.replace(/Objective ID:[^)]+/gi, " ");
  cleaned = cleaned.replace(/\([^)]+Objective ID[^)]*\)/gi, " ");
  cleaned = cleaned.replace(/\bcm[a-z0-9]{8,}\b/gi, " ");
  cleaned = cleaned.replace(/[•"“”]/g, " ");
  cleaned = cleaned.replace(/\r?\n+/g, " ");
  cleaned = cleaned.replace(/\s{2,}/g, " ");
  return cleaned.trim();
}

export const audioUtils = {
  resolveAudioUrl,
  encodeKeyForProxy,
  buildMessageId,
  sanitizeTranscriptText,
  upsertLiveKitTranscriptionSegment,
};

export const AUDIO_CONSTANTS = {
  AUDIO_PROXY_BASE,
  AUDIO_HOST_SUFFIX: getAudioHostSuffix(),
};
