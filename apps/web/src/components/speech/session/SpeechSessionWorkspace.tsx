"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown, { type Components } from "react-markdown";
import { ArrowLeft, Loader2, Mic, Pause, Play, Square, Sparkles } from "lucide-react";
import { Flex, Heading, Pill, Text, View } from "@instructure/ui";
import { Button } from "@/components/ui/button";
import { AiModulesInstUIProvider } from "@/components/ai-modules/AiModulesInstUIProvider";
import { cn } from "@/lib/utils";
import { playRecordStart, playRecordStop, playSuccess } from "@/lib/sound";
import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import ActiveVideoFeed from "@/components/speech/session/ActiveVideoFeed";
import SlideViewer from "@/components/speech/session/SlideViewer";
import type { SlideContent } from "@/lib/speech/fetch-slides";
import TranscriptListPanel from "@/components/speech/session/TranscriptListPanel";
import { useSpeechAnalysis } from "@/hooks/useSpeechAnalysis";
import {
  API_BASE,
  floatTo16BitPCM,
  getWebSocketParams,
  resampleTo16k,
  SAMPLE_RATE,
} from "@/lib/speech/audio-utils";
import { WavRecorder } from "@/lib/speech/wav-utils";
import { AudioChunker } from "@/lib/speech/audio-chunker";
import {
  DeepgramResponse,
  WordWithTimestamp,
  isCloseFrame,
  isCloseStreamResponse,
  isFinalizeResponse,
  isMetadataResponse,
  isTranscriptionResponse,
} from "@/types/coach";


type AudioContextConstructor = {
  new (): AudioContext;
};

function stripMarkdownFences(input: string): string {
  if (!input) return "";
  const fenced = input.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/i);
  return (fenced ? fenced[1] : input).trim();
}

const SCRIPT_MARKDOWN_COMPONENTS: Components = {
  h1: ({ children }) => (
    <h1 className="mt-2 mb-1.5 text-base font-bold leading-snug text-slate-900 first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-3 mb-1 text-[15px] font-semibold leading-snug text-slate-900 first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-2.5 mb-1 text-sm font-semibold leading-snug text-slate-900 first:mt-0">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="my-1.5 text-sm leading-relaxed text-slate-700">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="my-1.5 ml-4 list-disc space-y-0.5 text-sm text-slate-700 marker:text-slate-400">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-1.5 ml-4 list-decimal space-y-0.5 text-sm text-slate-700 marker:text-slate-400">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  code: ({ children }) => (
    <code className="rounded bg-slate-200/70 px-1 py-0.5 text-[12px] font-mono text-slate-800">
      {children}
    </code>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-slate-300 pl-3 text-sm italic text-slate-600">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-3 border-slate-200" />,
};

interface SpeechSessionWorkspaceProps {
  sessionId: string;
  started: boolean;
  initialScript?: string | null;
  cluster?: string | null;
  jobRole?: string | null;
  initialTranscripts?: SessionTranscriptsResponse | null;
  fromLesson?: boolean;
  curriculumClassId?: string | null;
  curriculumLessonId?: string | null;
  returnTo?: string | null;
  presentationMode?: boolean;
  slides?: SlideContent[] | null;
}

type TokenPayload = {
  token: string;
  expiresAt?: string;
};

export type SessionTranscriptVersion = {
  id: string;
  version: number;
  transcript: string | null;
  transcript_json: {
    words?: Array<Record<string, unknown>>;
    interim_words?: Array<Record<string, unknown>>;
    fullTranscript?: string;
    duration?: number;
    transcript?: string;
  } | null;
  is_final: boolean;
  created_at: string;
  updated_at: string;
};

export type SessionTranscriptsResponse = {
  success: boolean;
  message: string;
  session_id: string;
  active_version_id: string | null;
  max_versions: number;
  remaining_versions: number;
  data: SessionTranscriptVersion[];
};

const MAX_TRANSCRIPT_VERSIONS = 3;
const AUTO_SUBMIT_MAX_DURATION_SECONDS = 10 * 60;

type ScriptGenerationResponse = {
  delta?: string;
  script?: string;
  transcript_versions?: SessionTranscriptsResponse | null;
  detail?: string;
  message?: string;
};

function getBrowserAudioContext(): AudioContextConstructor {
  if (typeof window === "undefined") {
    throw new Error("AudioContext is not available");
  }

  const ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: AudioContextConstructor })
      .webkitAudioContext;

  if (!ctor) {
    throw new Error("AudioContext is not supported in this browser");
  }

  return ctor;
}

function normalizeTranscriptText(value: string | null | undefined) {
  if (typeof value !== "string") return null;
  const collapsed = value.replace(/\s+/g, " ").trim();
  return collapsed.length ? collapsed : null;
}

function buildSentenceFromWords(words: WordWithTimestamp[]) {
  return normalizeTranscriptText(
    words.map((word) => word.punctuated_word || word.text).join(" "),
  );
}

function buildWordKey(word: WordWithTimestamp) {
  const start = Number.isFinite(word.startTime)
    ? Math.round(word.startTime * 1000)
    : 0;
  const end = Number.isFinite(word.endTime)
    ? Math.round(word.endTime * 1000)
    : start;
  return `${start}:${end}:${word.text.toLowerCase()}`;
}

function mergeFinalWords(
  existing: WordWithTimestamp[],
  incoming: WordWithTimestamp[],
) {
  if (!incoming.length) {
    return existing;
  }

  const next = existing.slice();
  const seen = new Set(next.map(buildWordKey));

  for (const word of incoming) {
    const key = buildWordKey(word);
    if (seen.has(key)) continue;
    seen.add(key);
    next.push({ ...word, isFinal: true });
  }

  return next.sort(
    (a, b) =>
      a.startTime - b.startTime ||
      a.endTime - b.endTime ||
      a.text.localeCompare(b.text),
  );
}

function buildWordsFromTranscriptFallback(
  transcript: string,
  start: number | undefined,
  duration: number | undefined,
  isFinal: boolean,
) {
  const normalizedTranscript = normalizeTranscriptText(transcript);
  if (!normalizedTranscript) {
    return [] as WordWithTimestamp[];
  }

  const parts = normalizedTranscript.split(" ").filter(Boolean);
  if (!parts.length) {
    return [] as WordWithTimestamp[];
  }

  const safeStart = Number.isFinite(start) ? Number(start) : 0;
  const safeDuration = Number.isFinite(duration)
    ? Math.max(0, Number(duration))
    : 0;
  const step = safeDuration > 0 ? safeDuration / parts.length : 0.1;

  return parts.map((text, index) => {
    const wordStart = safeStart + index * step;
    const wordEnd = safeStart + (index + 1) * step;
    return {
      text,
      isFinal,
      startTime: Number.isFinite(wordStart) ? wordStart : index,
      endTime:
        Number.isFinite(wordEnd) && wordEnd >= wordStart
          ? wordEnd
          : wordStart + 0.1,
    } satisfies WordWithTimestamp;
  });
}

function parseExpiry(raw?: string): number | null {
  if (!raw) return null;
  const millis = Date.parse(raw);
  return Number.isFinite(millis) ? millis : null;
}

function readPersistedToken(sessionId: string): TokenPayload | null {
  if (typeof window === "undefined") return null;
  const token = window.sessionStorage.getItem(`speech-live-token:${sessionId}`);
  if (!token) return null;
  const expiresAt = window.sessionStorage.getItem(
    `speech-live-token-exp:${sessionId}`,
  );
  return { token, expiresAt: expiresAt || undefined };
}

function persistToken(sessionId: string, token: string, expiresAt?: string) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(`speech-live-token:${sessionId}`, token);
  if (expiresAt) {
    window.sessionStorage.setItem(
      `speech-live-token-exp:${sessionId}`,
      expiresAt,
    );
  } else {
    window.sessionStorage.removeItem(`speech-live-token-exp:${sessionId}`);
  }
}

function normalizeStoredWords(
  rawWords: unknown,
  defaultFinal = true,
): WordWithTimestamp[] {
  if (!Array.isArray(rawWords)) {
    return [];
  }

  return rawWords
    .filter(
      (word): word is Record<string, unknown> =>
        Boolean(word) && typeof word === "object",
    )
    .map((word) => {
      const text =
        typeof word.word === "string"
          ? word.word
          : typeof word.text === "string"
            ? word.text
            : "";
      const startValue =
        typeof word.start === "number"
          ? word.start
          : typeof word.startTime === "number"
            ? word.startTime
            : 0;
      const endValue =
        typeof word.end === "number"
          ? word.end
          : typeof word.endTime === "number"
            ? word.endTime
            : startValue;

      return {
        text,
        isFinal:
          typeof word.isFinal === "boolean"
            ? word.isFinal
            : typeof word.is_final === "boolean"
              ? word.is_final
              : defaultFinal,
        startTime: startValue,
        endTime: endValue,
        confidence:
          typeof word.confidence === "number" ? word.confidence : undefined,
        speaker: typeof word.speaker === "number" ? word.speaker : undefined,
        punctuated_word:
          typeof word.punctuated_word === "string"
            ? word.punctuated_word
            : undefined,
      } satisfies WordWithTimestamp;
    })
    .filter((word) => word.text.length > 0)
    .sort((a, b) => a.startTime - b.startTime || a.endTime - b.endTime);
}

function buildTranscriptPayload(
  sessionId: string,
  words: WordWithTimestamp[],
  interimWords: WordWithTimestamp[],
  sessionDuration: number,
) {
  const finalWords = words.filter((word) => word.isFinal);
  const liveWords = interimWords.filter((word) => !word.isFinal);
  const transcriptFromWords = normalizeTranscriptText(
    finalWords.map((word) => word.punctuated_word || word.text).join(" "),
  );
  const transcriptFromInterimWords = normalizeTranscriptText(
    liveWords.map((word) => word.punctuated_word || word.text).join(" "),
  );

  return {
    words: finalWords.map((word) => ({
      word: word.text,
      start: word.startTime,
      end: word.endTime,
      confidence: word.confidence,
      speaker: word.speaker,
      punctuated_word: word.punctuated_word,
    })),
    interim_words: liveWords.map((word) => ({
      word: word.text,
      start: word.startTime,
      end: word.endTime,
      confidence: word.confidence,
      speaker: word.speaker,
      punctuated_word: word.punctuated_word,
    })),
    fullTranscript: transcriptFromWords || transcriptFromInterimWords || "",
    sessionId,
    duration: sessionDuration,
    createdAt: new Date().toISOString(),
  };
}

export default function SpeechSessionWorkspace({
  sessionId,
  started,
  initialScript,
  cluster,
  jobRole,
  initialTranscripts,
  fromLesson,
  curriculumClassId,
  curriculumLessonId,
  returnTo,
  presentationMode = false,
  slides,
}: SpeechSessionWorkspaceProps) {
  const initialTranscriptVersions = useMemo(
    () =>
      Array.isArray(initialTranscripts?.data) ? initialTranscripts.data : [],
    [initialTranscripts],
  );
  const initialActiveVersionId = useMemo(() => {
    const payloadActive = initialTranscripts?.active_version_id ?? null;
    if (payloadActive) {
      return payloadActive;
    }
    return initialTranscriptVersions.length
      ? initialTranscriptVersions[initialTranscriptVersions.length - 1].id
      : null;
  }, [initialTranscriptVersions, initialTranscripts]);
  const initialMaxVersions = useMemo(() => {
    const rawMax = initialTranscripts?.max_versions;
    return typeof rawMax === "number" && Number.isFinite(rawMax)
      ? rawMax
      : MAX_TRANSCRIPT_VERSIONS;
  }, [initialTranscripts]);
  const initialRemainingVersions = useMemo(() => {
    const rawRemaining = initialTranscripts?.remaining_versions;
    if (typeof rawRemaining === "number" && Number.isFinite(rawRemaining)) {
      return Math.max(0, rawRemaining);
    }
    return Math.max(0, initialMaxVersions - initialTranscriptVersions.length);
  }, [
    initialMaxVersions,
    initialTranscriptVersions.length,
    initialTranscripts,
  ]);

  // router instance is unused in this component — second sub-component below
  // declares its own. Prefixed to keep lint quiet without changing intent.
  const _router = useRouter();
  void _router;

  const [hasStarted, setHasStarted] = useState(started);
  const [scriptMarkdown, setScriptMarkdown] = useState(initialScript || "");
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [scriptDifficulty, setScriptDifficulty] = useState<
    "easy" | "medium" | "hard"
  >("easy");
  const [isPreparing, setIsPreparing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isTranscriptLoading, setIsTranscriptLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sessionDuration, setSessionDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [words, setWords] = useState<WordWithTimestamp[]>([]);
  const [interimWords, setInterimWords] = useState<WordWithTimestamp[]>([]);
  const [hasRecordedAudio, setHasRecordedAudio] = useState(false);
  const [transcriptVersions, setTranscriptVersions] = useState<
    SessionTranscriptVersion[]
  >(initialTranscriptVersions);
  const [selectedTranscriptVersionId, setSelectedTranscriptVersionId] =
    useState<string | null>(initialActiveVersionId);
  const [activeTranscriptVersionId, setActiveTranscriptVersionId] = useState<
    string | null
  >(initialActiveVersionId);
  const [maxTranscriptVersions, setMaxTranscriptVersions] =
    useState(initialMaxVersions);
  const [remainingTranscriptVersions, setRemainingTranscriptVersions] =
    useState(initialRemainingVersions);
  const [isLoadingTranscriptVersions] = useState(false);
  const [isSavingTranscriptDraft, setIsSavingTranscriptDraft] = useState(false);
  const [isClientMounted, setIsClientMounted] = useState(false);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

  const slideTimestampsRef = useRef<Array<{ slide_number: number; offset_ms: number }>>([]);
  const recordingStartTimeRef = useRef<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const wavRecorderRef = useRef<WavRecorder | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const isHydratingTranscriptRef = useRef(false);
  const lastPersistedDraftHashRef = useRef<string | null>(null);
  const draftSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autoSubmitTriggeredRef = useRef(false);

  // Buffers tiny worklet frames into ~100ms chunks before sending to Deepgram
  const audioChunkerRef = useRef<AudioChunker | null>(null);

  const canGenerateScript = Boolean(cluster && jobRole);
  const canGenerateScriptVersion =
    canGenerateScript && remainingTranscriptVersions > 0;
  const selectedTranscriptVersion = useMemo(
    () =>
      transcriptVersions.find(
        (version) => version.id === selectedTranscriptVersionId,
      ) ?? null,
    [selectedTranscriptVersionId, transcriptVersions],
  );
  const isSelectedTranscriptEditable = useMemo(() => {
    if (!selectedTranscriptVersion) {
      return true;
    }
    return (
      selectedTranscriptVersion.id === activeTranscriptVersionId &&
      !selectedTranscriptVersion.is_final
    );
  }, [activeTranscriptVersionId, selectedTranscriptVersion]);
  const hasTranscriptSlotAvailable =
    remainingTranscriptVersions > 0 ||
    Boolean(
      selectedTranscriptVersion &&
      selectedTranscriptVersion.id === activeTranscriptVersionId &&
      !selectedTranscriptVersion.is_final,
    );
  const canStartRecording =
    !isPreparing &&
    !isRecording &&
    !isSubmitting &&
    !isLoadingTranscriptVersions &&
    isSelectedTranscriptEditable &&
    hasTranscriptSlotAvailable;
  const hasTranscriptContent = useMemo(
    () => words.some((word) => word.isFinal) || interimWords.length > 0,
    [interimWords.length, words],
  );
  const transcriptDraftPayload = useMemo(
    () =>
      buildTranscriptPayload(sessionId, words, interimWords, sessionDuration),
    [interimWords, sessionDuration, sessionId, words],
  );
  const transcriptDraftHash = useMemo(
    () => JSON.stringify(transcriptDraftPayload),
    [transcriptDraftPayload],
  );

  useEffect(() => {
    setIsClientMounted(true);
  }, []);

  useEffect(() => {
    if (!isRecording) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      setSessionDuration((prev) => prev + 1);
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isRecording]);

  const stopRealtimeCapture = useCallback(() => {
    audioChunkerRef.current = null;

    if (workletNodeRef.current) {
      try { workletNodeRef.current.disconnect(); } catch {}
      workletNodeRef.current = null;
    }

    if (audioContextRef.current) {
      try { void audioContextRef.current.close(); } catch {}
      audioContextRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (wsRef.current) {
      try { wsRef.current.close(); } catch {}
      wsRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopRealtimeCapture();
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (draftSaveTimerRef.current) {
        clearTimeout(draftSaveTimerRef.current);
      }
    };
  }, [stopRealtimeCapture]);

  const applyTranscriptVersionToWorkspace = useCallback(
    (version: SessionTranscriptVersion | null) => {
      isHydratingTranscriptRef.current = true;

      const payload = version?.transcript_json ?? null;
      const normalizedWords = normalizeStoredWords(payload?.words);
      const normalizedInterimWords = normalizeStoredWords(
        payload?.interim_words,
        false,
      ).map((word) => ({ ...word, isFinal: false }));
      const fallbackTranscript = normalizeTranscriptText(
        typeof payload?.fullTranscript === "string"
          ? payload.fullTranscript
          : typeof payload?.transcript === "string"
            ? payload.transcript
            : (version?.transcript ?? null),
      );
      const restoredDuration =
        typeof payload?.duration === "number" &&
        Number.isFinite(payload.duration)
          ? Math.max(0, Math.floor(payload.duration))
          : 0;
      const fallbackWords =
        normalizedWords.length === 0 && fallbackTranscript
          ? buildWordsFromTranscriptFallback(
              fallbackTranscript,
              0,
              restoredDuration,
              true,
            )
          : [];
      const restoredWords = normalizedWords.length
        ? normalizedWords
        : fallbackWords;

      setWords(restoredWords);
      setInterimWords(normalizedInterimWords);
      setSessionDuration(restoredDuration);
      setHasRecordedAudio(false);

      const persistedPayload = buildTranscriptPayload(
        sessionId,
        restoredWords,
        normalizedInterimWords,
        restoredDuration,
      );
      lastPersistedDraftHashRef.current = JSON.stringify(persistedPayload);

      if (typeof window === "undefined") {
        isHydratingTranscriptRef.current = false;
        return;
      }

      window.setTimeout(() => {
        isHydratingTranscriptRef.current = false;
      }, 0);
    },
    [sessionId],
  );

  const applyTranscriptVersionsResponse = useCallback(
    (
      payload: SessionTranscriptsResponse,
      preferredVersionId?: string | null,
      options?: { hydrateWorkspace?: boolean },
    ): SessionTranscriptVersion | null => {
      const versions = Array.isArray(payload.data) ? payload.data : [];
      const activeId =
        payload.active_version_id ??
        (versions.length > 0 ? versions[versions.length - 1].id : null);
      const resolvedVersionId =
        (preferredVersionId &&
          versions.some((version) => version.id === preferredVersionId) &&
          preferredVersionId) ||
        (activeId && versions.some((version) => version.id === activeId)
          ? activeId
          : null) ||
        (versions.length > 0 ? versions[versions.length - 1].id : null);
      const selectedVersion =
        versions.find((version) => version.id === resolvedVersionId) ?? null;

      setTranscriptVersions(versions);
      setActiveTranscriptVersionId(activeId);
      setSelectedTranscriptVersionId(resolvedVersionId);
      setMaxTranscriptVersions(
        typeof payload.max_versions === "number" &&
          Number.isFinite(payload.max_versions)
          ? payload.max_versions
          : MAX_TRANSCRIPT_VERSIONS,
      );
      setRemainingTranscriptVersions(
        typeof payload.remaining_versions === "number" &&
          Number.isFinite(payload.remaining_versions)
          ? Math.max(0, payload.remaining_versions)
          : Math.max(0, MAX_TRANSCRIPT_VERSIONS - versions.length),
      );

      if (options?.hydrateWorkspace !== false) {
        applyTranscriptVersionToWorkspace(selectedVersion);
      }
      return selectedVersion;
    },
    [applyTranscriptVersionToWorkspace],
  );

  const saveTranscriptDraft = useCallback(
    async ({
      transcriptPayload,
      preferredVersionId = null,
      silent = false,
    }: {
      transcriptPayload?: ReturnType<typeof buildTranscriptPayload>;
      preferredVersionId?: string | null;
      silent?: boolean;
    } = {}) => {
      if (hasStarted) {
        return null;
      }

      setIsSavingTranscriptDraft(true);

      try {
        const payloadToPersist = transcriptPayload ?? transcriptDraftPayload;
        const response = await fetch("/api/speech/transcript", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            session_id: sessionId,
            transcript_json: payloadToPersist,
          }),
        });

        const payload = (await response.json().catch(() => ({}))) as
          | SessionTranscriptsResponse
          | { detail?: string; message?: string };

        if (!response.ok || !("data" in payload)) {
          const defaultMessage = "Failed to save transcript draft";
          throw new Error(
            payload && "detail" in payload
              ? payload.detail || payload.message || defaultMessage
              : defaultMessage,
          );
        }

        const selectedVersion = applyTranscriptVersionsResponse(
          payload,
          preferredVersionId,
          { hydrateWorkspace: false },
        );
        if (selectedVersion?.id === payload.active_version_id) {
          lastPersistedDraftHashRef.current = JSON.stringify(payloadToPersist);
        }
        if (!silent) {
          setError(null);
        }
        return payload;
      } catch (saveError) {
        if (!silent) {
          setError(
            saveError instanceof Error
              ? saveError.message
              : "Failed to save transcript draft",
          );
        }
        return null;
      } finally {
        setIsSavingTranscriptDraft(false);
      }
    },
    [
      applyTranscriptVersionsResponse,
      hasStarted,
      sessionId,
      transcriptDraftPayload,
    ],
  );

  const hasHydratedInitialTranscriptRef = useRef(false);

  useEffect(() => {
    if (hasStarted || hasHydratedInitialTranscriptRef.current) {
      return;
    }

    hasHydratedInitialTranscriptRef.current = true;
    const selectedVersion =
      transcriptVersions.find(
        (version) => version.id === selectedTranscriptVersionId,
      ) ??
      transcriptVersions[transcriptVersions.length - 1] ??
      null;
    applyTranscriptVersionToWorkspace(selectedVersion);
  }, [
    applyTranscriptVersionToWorkspace,
    hasStarted,
    selectedTranscriptVersionId,
    transcriptVersions,
  ]);

  useEffect(() => {
    if (hasStarted || !isSelectedTranscriptEditable) {
      return;
    }

    if (!selectedTranscriptVersion) {
      return;
    }

    if (!isRecording && !isPaused) {
      return;
    }

    if (
      isLoadingTranscriptVersions ||
      isSavingTranscriptDraft ||
      isHydratingTranscriptRef.current
    ) {
      return;
    }

    if (transcriptDraftHash === lastPersistedDraftHashRef.current) {
      return;
    }

    if (draftSaveTimerRef.current) {
      clearTimeout(draftSaveTimerRef.current);
    }

    draftSaveTimerRef.current = setTimeout(() => {
      void saveTranscriptDraft({
        transcriptPayload: transcriptDraftPayload,
        preferredVersionId: activeTranscriptVersionId,
        silent: true,
      });
    }, 1200);

    return () => {
      if (draftSaveTimerRef.current) {
        clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
    };
  }, [
    activeTranscriptVersionId,
    hasStarted,
    isLoadingTranscriptVersions,
    isPaused,
    isRecording,
    isSavingTranscriptDraft,
    isSelectedTranscriptEditable,
    selectedTranscriptVersion,
    saveTranscriptDraft,
    transcriptDraftHash,
    transcriptDraftPayload,
  ]);

  const getLiveToken = useCallback(async (): Promise<TokenPayload> => {
    const persisted = readPersistedToken(sessionId);
    const expiryMs = parseExpiry(persisted?.expiresAt);
    if (persisted?.token && expiryMs && expiryMs - Date.now() > 30_000) {
      return persisted;
    }

    if (persisted?.token && !expiryMs) {
      return persisted;
    }

    const response = await fetch(
      `/api/speech/sessions/${sessionId}/token`,
      {
        method: "POST",
        credentials: "include",
      },
    );

    const payload = (await response.json().catch(() => ({}))) as {
      token?: string;
      expires_at?: string;
      detail?: string;
      message?: string;
    };

    if (!response.ok || !payload.token) {
      if (response.status === 409) {
        throw new Error(
          "Session already started. Redirecting to processing view.",
        );
      }
      throw new Error(
        payload.detail || payload.message || "Failed to refresh live token",
      );
    }

    persistToken(sessionId, payload.token, payload.expires_at);
    return {
      token: payload.token,
      expiresAt: payload.expires_at,
    };
  }, [sessionId]);

  const processDeepgramResponse = useCallback((response: DeepgramResponse) => {
    if (isTranscriptionResponse(response)) {
      const alternative = response.channel.alternatives[0];
      const transcript = alternative?.transcript ?? "";
      const isFinal = Boolean(response.is_final);
      const baseWords: WordWithTimestamp[] =
        alternative?.words
          ?.map((word) => {
            return {
              text: word.word,
              isFinal,
              startTime: word.start,
              endTime: word.end,
              confidence: word.confidence,
              speaker: word.speaker,
              punctuated_word: word.punctuated_word,
            };
          })
          .filter((word) => word.text.trim().length > 0) ?? [];

      const sentenceFromWords = buildSentenceFromWords(baseWords) ?? null;
      const normalizedTranscript = normalizeTranscriptText(transcript);
      const fallbackWords =
        baseWords.length === 0 && (normalizedTranscript || sentenceFromWords)
          ? buildWordsFromTranscriptFallback(
              normalizedTranscript ?? sentenceFromWords ?? "",
              response.start,
              response.duration,
              isFinal,
            )
          : [];
      const mappedWords = baseWords.length ? baseWords : fallbackWords;

      if (isFinal) {
        if (mappedWords.length) {
          setWords((prev) =>
            mergeFinalWords(
              prev,
              mappedWords.map((word) => ({ ...word, isFinal: true })),
            ),
          );
        }
        setInterimWords([]);
      } else {
        setInterimWords(
          mappedWords.map((word) => ({
            ...word,
            isFinal: false,
          })),
        );
      }

      setIsTranscriptLoading(false);
      return;
    }

    if (isFinalizeResponse(response) || isMetadataResponse(response)) {
      return;
    }

    if (isCloseStreamResponse(response) || isCloseFrame(response)) {
      setIsRecording(false);
      setIsTranscriptLoading(false);
    }
  }, []);

  const handleSelectTranscriptVersion = useCallback(
    (versionId: string) => {
      if (isRecording || isPaused || isPreparing) {
        return;
      }

      setSelectedTranscriptVersionId(versionId);
      const selectedVersion =
        transcriptVersions.find((version) => version.id === versionId) ?? null;
      applyTranscriptVersionToWorkspace(selectedVersion);
      setError(null);
    },
    [
      applyTranscriptVersionToWorkspace,
      isPaused,
      isPreparing,
      isRecording,
      transcriptVersions,
    ],
  );

  const advanceSlide = useCallback(() => {
    if (!presentationMode || !slides?.length) return;
    setCurrentSlideIndex((prev) => {
      // Already on last slide — nothing to do
      if (prev >= slides.length - 1) return prev;
      const nextIndex = prev + 1;
      const slide = slides[nextIndex];
      if (!slide) return prev;
      const offsetMs = recordingStartTimeRef.current
        ? Date.now() - recordingStartTimeRef.current
        : 0;
      // Deduplicate: skip if last recorded entry is already this slide
      const last = slideTimestampsRef.current[slideTimestampsRef.current.length - 1];
      if (!last || last.slide_number !== slide.slide_number) {
        slideTimestampsRef.current.push({ slide_number: slide.slide_number, offset_ms: offsetMs });
      }
      return nextIndex;
    });
  }, [presentationMode, slides]);

  const goBackSlide = useCallback(() => {
    if (!presentationMode || !slides?.length) return;
    // Back-navigation intentionally does not record a timestamp — the coach
    // treats the revisited slide as a continuation of the previous segment.
    setCurrentSlideIndex((prev) => Math.max(prev - 1, 0));
  }, [presentationMode, slides]);

  const startRecording = useCallback(async () => {
    if (!isSelectedTranscriptEditable) {
      setError(
        "This transcript version is read-only. Generate a new script to create another version.",
      );
      return;
    }

    if (!hasTranscriptSlotAvailable) {
      setError(
        `Transcript version limit reached (${maxTranscriptVersions}/${maxTranscriptVersions}).`,
      );
      return;
    }

    setError(null);
    setIsPreparing(true);
    setIsTranscriptLoading(true);

    try {
      if (!wavRecorderRef.current) {
        wavRecorderRef.current = new WavRecorder(SAMPLE_RATE, 1, 16);
      }
      audioChunkerRef.current = new AudioChunker(SAMPLE_RATE, 100, 1000);

      const liveToken = await getLiveToken();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const AudioContextCtor = getBrowserAudioContext();
      const audioContext = new AudioContextCtor();
      audioContextRef.current = audioContext;
      await audioContext.audioWorklet.addModule("/pcm-processor.js");

      const source = audioContext.createMediaStreamSource(stream);
      const workletNode = new AudioWorkletNode(audioContext, "pcm-processor");
      workletNodeRef.current = workletNode;
      source.connect(workletNode);

      const wsParams = getWebSocketParams();
      const ws = new WebSocket(`${API_BASE}?${wsParams.toString()}`, [
        "Bearer",
        liveToken.token,
      ]);
      wsRef.current = ws;

      ws.onopen = () => {
        // On resume (isPaused), keep the existing start time and accumulated
        // timestamps so the coach sees a continuous timeline across pauses.
        if (!isPaused) {
          recordingStartTimeRef.current = Date.now();
          slideTimestampsRef.current = [];
        }
        setIsRecording(true);
        setIsPaused(false);
        setIsPreparing(false);
        playRecordStart();
      };

      ws.onmessage = (event) => {
        try {
          const response: DeepgramResponse = JSON.parse(event.data);
          processDeepgramResponse(response);
        } catch {
        }
      };

      ws.onerror = () => {
        setIsRecording(false);
        setIsPreparing(false);
        setIsTranscriptLoading(false);
        setError("Live transcription connection failed");
      };

      ws.onclose = () => {
        setIsRecording(false);
        setIsTranscriptLoading(false);
      };

      workletNode.port.onmessage = (event) => {
        const input = event.data as Float32Array;
        const resampled = resampleTo16k(input, audioContext.sampleRate);
        wavRecorderRef.current?.addChunk(resampled);
        if (resampled.length > 0) setHasRecordedAudio(true);
        for (const chunk of audioChunkerRef.current?.push(resampled) ?? []) {
          if (ws.readyState === WebSocket.OPEN) ws.send(floatTo16BitPCM(chunk));
        }
      };
    } catch (startError) {
      setIsRecording(false);
      setIsPreparing(false);
      setIsTranscriptLoading(false);
      setError(
        startError instanceof Error
          ? startError.message
          : "Failed to start recording",
      );

      if (
        startError instanceof Error &&
        startError.message.includes("already started")
      ) {
        setHasStarted(true);
      }
    }
  }, [
    getLiveToken,
    hasTranscriptSlotAvailable,
    isPaused,
    isSelectedTranscriptEditable,
    maxTranscriptVersions,
    processDeepgramResponse,
  ]);

  const pauseRecording = useCallback(() => {
    stopRealtimeCapture();
    setIsRecording(false);
    setIsTranscriptLoading(false);
    setIsPaused(true);
    playRecordStop();
  }, [stopRealtimeCapture]);

  const finishRecording = useCallback(async () => {
    if (!isSelectedTranscriptEditable) {
      setError(
        "This transcript version is read-only. Generate a new script to create another version.",
      );
      return;
    }

    if (!hasRecordedAudio) {
      setError("Record audio before finishing this transcript version.");
      return;
    }

    stopRealtimeCapture();
    setIsRecording(false);
    setIsTranscriptLoading(false);
    setIsPaused(false);
    setIsSubmitting(true);
    setError(null);
    playRecordStop();

    try {
      if (draftSaveTimerRef.current) {
        clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }

      const audioBlob = wavRecorderRef.current?.getWavBlob();
      if (!audioBlob) {
        throw new Error("No audio recorded to upload");
      }

      const transcriptData = buildTranscriptPayload(
        sessionId,
        words,
        interimWords,
        sessionDuration,
      );

      // Step 1: upload audio + transcript to R2 via Next.js route
      const uploadForm = new FormData();
      uploadForm.append("audio_file", audioBlob, `speech-${sessionId}.wav`);
      uploadForm.append("transcript_json", JSON.stringify(transcriptData));
      if (presentationMode && slideTimestampsRef.current.length > 0) {
        uploadForm.append("slide_timestamps", JSON.stringify(slideTimestampsRef.current));
      }

      const uploadResponse = await fetch(
        `/api/speech/sessions/${sessionId}/upload`,
        {
          method: "POST",
          body: uploadForm,
        },
      );

      const uploadPayload = (await uploadResponse.json().catch(() => ({}))) as {
        error?: string;
        detail?: string;
        message?: string;
      };
      if (!uploadResponse.ok) {
        throw new Error(
          uploadPayload.error || uploadPayload.detail || uploadPayload.message || "Failed to upload recording",
        );
      }

      // Step 2: trigger Mastra analysis workflow
      const response = await fetch(
        `/api/speech/sessions/${sessionId}/start`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
        },
      );

      const payload = (await response.json().catch(() => ({}))) as {
        detail?: string;
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        if (response.status === 429) {
          throw new Error(
            "Speech analysis is rate-limited. Please retry shortly.",
          );
        }
        throw new Error(
          payload.error || payload.detail || payload.message || "Failed to start analysis",
        );
      }

      playSuccess();
      wavRecorderRef.current = null;
      setHasRecordedAudio(false);
      setHasStarted(true);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Failed to submit recording",
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [
    interimWords,
    isSelectedTranscriptEditable,
    presentationMode,
    sessionDuration,
    sessionId,
    stopRealtimeCapture,
    hasRecordedAudio,
    words,
  ]);

  useEffect(() => {
    if (!isRecording || isSubmitting || hasStarted) {
      return;
    }
    if (autoSubmitTriggeredRef.current) {
      return;
    }
    if (sessionDuration < AUTO_SUBMIT_MAX_DURATION_SECONDS) {
      return;
    }

    autoSubmitTriggeredRef.current = true;
    void finishRecording();
  }, [finishRecording, hasStarted, isRecording, isSubmitting, sessionDuration]);

  const handleGenerateScript = useCallback(async () => {
    if (!cluster || !jobRole) return;
    if (remainingTranscriptVersions <= 0) {
      setScriptError(
        `Transcript version limit reached (${maxTranscriptVersions}/${maxTranscriptVersions}).`,
      );
      return;
    }
    setIsGeneratingScript(true);
    setScriptError(null);
    setScriptMarkdown("");

    try {
      const response = await fetch("/api/speech/transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "script",
          session_id: sessionId,
          create_new_version: true,
          cluster,
          role: jobRole,
          difficulty: scriptDifficulty,
        }),
      });

      if (!response.ok) {
        const payload = (await response
          .json()
          .catch(() => ({}))) as ScriptGenerationResponse;
        throw new Error(
          payload.detail || payload.message || "Failed to generate script",
        );
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/event-stream")) {
        const payload = (await response
          .json()
          .catch(() => ({}))) as ScriptGenerationResponse;
        if (!payload.script) {
          throw new Error("No script returned");
        }
        setScriptMarkdown(payload.script);
        if (payload.transcript_versions) {
          applyTranscriptVersionsResponse(
            payload.transcript_versions,
            payload.transcript_versions.active_version_id,
          );
        }
        return;
      }

      if (!response.body) {
        throw new Error("Empty stream response from script generator.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let aggregatedScript = "";

      const handleEvent = (event: string, rawData: string) => {
        let payload: ScriptGenerationResponse = {};
        try {
          payload = rawData
            ? (JSON.parse(rawData) as ScriptGenerationResponse)
            : {};
        } catch {
          payload = {};
        }

        if (event === "script_delta") {
          const delta = typeof payload.delta === "string" ? payload.delta : "";
          if (delta) {
            aggregatedScript += delta;
            setScriptMarkdown(aggregatedScript);
          }
          return;
        }

        if (event === "script_complete") {
          if (typeof payload.script === "string") {
            aggregatedScript = payload.script;
            setScriptMarkdown(payload.script);
          }
          if (payload.transcript_versions) {
            applyTranscriptVersionsResponse(
              payload.transcript_versions,
              payload.transcript_versions.active_version_id,
            );
          }
          return;
        }

        if (event === "error") {
          throw new Error(payload.message || "Script generation failed.");
        }
      };

      let streamEnded = false;
      while (!streamEnded) {
        const { done, value } = await reader.read();
        if (done) {
          streamEnded = true;
          buffer += decoder.decode();
        } else if (value) {
          buffer += decoder.decode(value, { stream: true });
        }

        let separatorIndex = buffer.indexOf("\n\n");
        while (separatorIndex !== -1) {
          const rawEvent = buffer.slice(0, separatorIndex).trim();
          buffer = buffer.slice(separatorIndex + 2);

          if (rawEvent.length > 0) {
            let eventName = "message";
            const dataLines: string[] = [];
            for (const line of rawEvent.split(/\r?\n/)) {
              if (line.startsWith("event:")) {
                eventName = line.slice("event:".length).trim();
              } else if (line.startsWith("data:")) {
                dataLines.push(line.slice("data:".length).trim());
              }
            }
            handleEvent(eventName, dataLines.join("\n"));
          }

          separatorIndex = buffer.indexOf("\n\n");
        }
      }

      if (!aggregatedScript.trim()) {
        throw new Error("No script returned");
      }
    } catch (generationError) {
      setScriptError(
        generationError instanceof Error
          ? generationError.message
          : "Failed to generate script",
      );
    } finally {
      setIsGeneratingScript(false);
    }
  }, [
    applyTranscriptVersionsResponse,
    cluster,
    jobRole,
    maxTranscriptVersions,
    remainingTranscriptVersions,
    scriptDifficulty,
    sessionId,
  ]);

  if (hasStarted) {
    return (
      <SpeechSessionProcessing
        sessionId={sessionId}
        fromLesson={fromLesson}
        curriculumClassId={curriculumClassId}
        curriculumLessonId={curriculumLessonId}
        returnTo={returnTo}
      />
    );
  }

  const transcriptVersionControls = (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm">
      <div className="space-y-3">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Transcript Version
          </p>
          {isClientMounted ? (
            <Select
              value={selectedTranscriptVersionId ?? undefined}
              onValueChange={handleSelectTranscriptVersion}
              disabled={
                isLoadingTranscriptVersions ||
                isRecording ||
                isPaused ||
                isPreparing
              }
            >
              <SelectTrigger className="h-9">
                <SelectValue
                  placeholder={
                    isLoadingTranscriptVersions
                      ? "Loading transcript versions..."
                      : "No transcript version yet"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {transcriptVersions.map((version) => (
                  <SelectItem key={version.id} value={version.id}>
                    {`Version ${version.version} · ${
                      version.is_final ? "Final" : "Draft"
                    }`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <div className="flex h-9 items-center rounded-md border border-input bg-transparent px-3 text-sm text-slate-500">
              {selectedTranscriptVersion
                ? `Version ${selectedTranscriptVersion.version} · ${
                    selectedTranscriptVersion.is_final ? "Final" : "Draft"
                  }`
                : "No transcript version yet"}
            </div>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {remainingTranscriptVersions} of {maxTranscriptVersions} versions
          remaining
        </span>
        {!isSelectedTranscriptEditable && selectedTranscriptVersion ? (
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Read-only
          </span>
        ) : null}
      </div>
    </div>
  );

  const difficultyControls = (
    <div className="space-y-1.5">
      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
        Difficulty
      </p>
      <div
        role="radiogroup"
        aria-label="Script difficulty"
        className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
      >
        {(
          [
            { id: "easy", label: "Easy", hint: "Grade 4 · short sentences" },
            { id: "medium", label: "Medium", hint: "Grade 7 · workplace tone" },
            { id: "hard", label: "Hard", hint: "Grade 10 · industry depth" },
          ] as const
        ).map((opt) => {
          const selected = scriptDifficulty === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              title={opt.hint}
              disabled={isGeneratingScript}
              onClick={() => setScriptDifficulty(opt.id)}
              className={cn(
                "rounded-md px-2 py-1.5 text-[12px] font-semibold transition-colors",
                selected
                  ? "bg-white text-[#0E68B3] shadow-sm ring-1 ring-[#0E68B3]/30"
                  : "text-slate-600 hover:bg-white/60",
                isGeneratingScript ? "cursor-not-allowed opacity-60" : "",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <AiModulesInstUIProvider>
    <div className="space-y-4">
      {fromLesson ? (
        <ReturnToLesson className="w-fit" />
      ) : null}

      <div className="flex gap-3.75 max-lg:flex-col">
        {/* ── Left sidebar: Practice Script (caps at viewport height so the
            generated markdown stays scrollable inside the card instead of
            stretching the page) ── */}
        <div className="flex flex-col gap-3.75 shrink-0 lg:w-76 lg:self-start lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
          {/* Practice Script card */}
          <div className="flex flex-1 min-h-0 flex-col overflow-clip rounded-canvas-lg border border-[#E8EAEC] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
            <View
              as="div"
              background="secondary"
              borderWidth="0 0 small 0"
              borderColor="primary"
              padding="small medium"
            >
              <Flex alignItems="start" gap="small">
                <Flex.Item>
                  <span
                    className="mt-0.5 inline-block h-9 w-1 rounded-full bg-[#0E68B3]"
                    aria-hidden
                  />
                </Flex.Item>
                <Flex.Item shouldGrow shouldShrink>
                  <Text
                    size="small"
                    weight="weightImportant"
                    color="secondary"
                    transform="uppercase"
                  >
                    Practice script
                  </Text>
                  <View as="div" margin="xxx-small 0 0 0">
                    <Heading variant="titleCardRegular" level="h2">
                      {cluster && jobRole
                        ? `${jobRole} practice`
                        : "Speech practice"}
                    </Heading>
                  </View>
                  <View as="div" margin="xxx-small 0 0 0">
                    <Text size="small" color="secondary">
                      {cluster && jobRole
                        ? `Practicing for ${cluster}`
                        : "Optional warmup script"}
                    </Text>
                  </View>
                </Flex.Item>
                <Flex.Item>
                  <Mic className="h-5 w-5 text-[#0E68B3] shrink-0" aria-hidden />
                </Flex.Item>
              </Flex>
            </View>

            {/* Script content */}
            <div className="flex flex-1 min-h-0 flex-col gap-6 p-6">
              {!scriptMarkdown ? (
                <div className="flex flex-1 flex-col gap-3">
                  <div className="mt-auto space-y-3">
                    {transcriptVersionControls}
                    {difficultyControls}
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={handleGenerateScript}
                      disabled={!canGenerateScriptVersion || isGeneratingScript}
                    >
                      {isGeneratingScript ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <Sparkles className="mr-2 h-4 w-4" />
                          Generate Script
                        </>
                      )}
                    </Button>
                    {scriptError ? (
                      <p className="text-xs text-rose-600">{scriptError}</p>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  <div className="min-h-0 flex-1 overflow-y-auto rounded-[10px] border border-slate-100 bg-slate-50/50 px-4 py-3">
                    <div className="text-sm leading-relaxed text-slate-800 [&_strong]:font-semibold [&_em]:italic [&_a]:text-[#0E68B3] [&_a]:underline">
                      <ReactMarkdown components={SCRIPT_MARKDOWN_COMPONENTS}>
                        {stripMarkdownFences(scriptMarkdown)}
                      </ReactMarkdown>
                    </div>
                  </div>
                  {transcriptVersionControls}
                  {difficultyControls}
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleGenerateScript}
                    disabled={!canGenerateScriptVersion || isGeneratingScript}
                  >
                    Regenerate + New Version
                  </Button>
                </div>
              )}

            </div>
          </div>
        </div>

        {/* ── Right main area: two stacked cards ── */}
        <div className="flex flex-1 flex-col gap-3.75 min-w-0">
          {/* Live Session Camera card */}
          <div className="flex flex-col overflow-clip rounded-canvas-lg border border-[#E8EAEC] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
            <View
              as="div"
              background="secondary"
              borderWidth="0 0 small 0"
              borderColor="primary"
              padding="small medium"
            >
              <Flex alignItems="start" gap="small">
                <Flex.Item>
                  <span
                    className={cn(
                      "mt-0.5 inline-block h-9 w-1 rounded-full",
                      isRecording
                        ? "bg-[#E0061F]"
                        : isPaused
                          ? "bg-[#F59E0B]"
                          : "bg-[#0E68B3]",
                    )}
                    aria-hidden
                  />
                </Flex.Item>
                <Flex.Item shouldGrow shouldShrink>
                  <Flex alignItems="center" gap="x-small">
                    <Flex.Item>
                      <Text
                        size="small"
                        weight="weightImportant"
                        color="secondary"
                        transform="uppercase"
                      >
                        Live session
                      </Text>
                    </Flex.Item>
                    <Flex.Item>
                      <Pill
                        color={
                          isRecording
                            ? "danger"
                            : isPaused
                              ? "warning"
                              : "primary"
                        }
                      >
                        {isRecording
                          ? "Recording"
                          : isPaused
                            ? "Paused"
                            : "Ready"}
                      </Pill>
                    </Flex.Item>
                  </Flex>
                  <View as="div" margin="xxx-small 0 0 0">
                    <Heading variant="titleCardRegular" level="h2">
                      {jobRole ? `${jobRole} practice` : "Speech practice"}
                    </Heading>
                  </View>
                </Flex.Item>
                <Flex.Item>
                  <Mic className="h-5 w-5 text-[#0E68B3] shrink-0" aria-hidden />
                </Flex.Item>
              </Flex>
            </View>

            {/* Camera / Slide viewer + controls */}
            <div className="flex flex-col gap-3 p-4">
              {presentationMode && slides?.length ? (
                <SlideViewer
                  sessionId={sessionId}
                  totalSlides={slides.length}
                  currentIndex={currentSlideIndex}
                  onNext={advanceSlide}
                  onPrev={goBackSlide}
                  isRecording={isRecording}
                  isPaused={isPaused}
                  isPreparing={isPreparing}
                  canStartRecording={canStartRecording}
                  onStartRecording={startRecording}
                  sessionDuration={sessionDuration}
                />
              ) : (
                <div className="relative h-110 overflow-hidden rounded-xl bg-black">
                  <ActiveVideoFeed className="h-full w-full object-cover" />
                  <div className="absolute bottom-4 right-4 rounded-full bg-black/55 px-3 py-1 text-xs text-white">
                    {Math.floor(sessionDuration / 60)
                      .toString()
                      .padStart(2, "0")}
                    :{(sessionDuration % 60).toString().padStart(2, "0")}
                  </div>
                  {!isRecording && (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/35 px-4 text-center">
                      <span className="text-xs font-bold uppercase tracking-wider text-white/80">
                        {isPaused ? "Session paused" : "Ready when you are"}
                      </span>
                      <Button
                        type="button"
                        onClick={startRecording}
                        disabled={!canStartRecording}
                        className="rounded-full bg-linear-to-b from-blue-600 to-[#1e3a8a] border border-[#284bad] px-6 py-3 text-base font-bold text-[#f2f3fd] shadow-[0_8px_24px_-8px_rgba(30,58,138,0.65)] hover:from-blue-700 hover:to-[#1e3a8a]"
                      >
                        {isPreparing ? (
                          <>
                            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                            Connecting…
                          </>
                        ) : (
                          <>
                            <Mic className="mr-2 h-5 w-5" />
                            {isPaused ? "Resume recording" : "Start recording"}
                          </>
                        )}
                      </Button>
                      {jobRole ? (
                        <p className="text-sm text-white/75 max-w-xs">
                          {isPaused
                            ? "Pick up where you left off."
                            : `We'll capture your ${jobRole} practice in real time.`}
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              )}

              {(isRecording || isPaused) && (
                <div className="flex gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={pauseRecording}
                    disabled={!isRecording}
                    className="flex-1 text-sm"
                  >
                    <Pause className="mr-1.5 h-4 w-4" />
                    Pause
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={finishRecording}
                    disabled={
                      isSubmitting ||
                      !isSelectedTranscriptEditable ||
                      !hasRecordedAudio ||
                      (!hasTranscriptContent && !isRecording)
                    }
                    className="flex-1 bg-emerald-600 text-sm text-white hover:bg-emerald-700"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                        Sending…
                      </>
                    ) : (
                      <>
                        <Square className="mr-1.5 h-4 w-4" />
                        Finish
                      </>
                    )}
                  </Button>
                </div>
              )}

              {error ? (
                <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {error}
                </div>
              ) : null}
            </div>
          </div>

          {/* Live Transcript card */}
          <div className="flex flex-col overflow-clip rounded-canvas-lg border border-[#E8EAEC] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
            <View
              as="div"
              background="secondary"
              borderWidth="0 0 small 0"
              borderColor="primary"
              padding="small medium"
            >
              <Flex alignItems="start" gap="small">
                <Flex.Item>
                  <span
                    className="mt-0.5 inline-block h-9 w-1 rounded-full bg-[#6B4CD8]"
                    aria-hidden
                  />
                </Flex.Item>
                <Flex.Item shouldGrow shouldShrink>
                  <Text
                    size="small"
                    weight="weightImportant"
                    color="secondary"
                    transform="uppercase"
                  >
                    Live transcript
                  </Text>
                  <View as="div" margin="xxx-small 0 0 0">
                    <Heading variant="titleCardRegular" level="h2">
                      What we hear
                    </Heading>
                  </View>
                </Flex.Item>
                <Flex.Item>
                  <Pill color="info">
                    {words.length} {words.length === 1 ? "word" : "words"}
                  </Pill>
                </Flex.Item>
              </Flex>
            </View>

            {/* Transcript content */}
            <div className="bg-white">
              <TranscriptListPanel
                className="min-h-45 md:min-h-65 flex-1"
                isConnected={isRecording || isPaused}
                isTranscriptLoading={isTranscriptLoading}
                finalWords={words}
                interimWords={interimWords}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
    </AiModulesInstUIProvider>
  );
}

function SpeechSessionProcessing({
  sessionId,
  fromLesson,
  curriculumClassId,
  curriculumLessonId,
  returnTo,
}: {
  sessionId: string;
  fromLesson?: boolean;
  curriculumClassId?: string | null;
  curriculumLessonId?: string | null;
  returnTo?: string | null;
}) {
  const router = useRouter();
  const resultsUrl = useMemo(() => {
    const next = new URLSearchParams();
    if (fromLesson) next.set("fromLesson", "true");
    if (curriculumClassId) next.set("curriculumClassId", curriculumClassId);
    if (curriculumLessonId) next.set("curriculumLessonId", curriculumLessonId);
    if (returnTo) next.set("returnTo", returnTo);
    const qs = next.toString();
    return `/speech/${sessionId}/results${qs ? `?${qs}` : ""}`;
  }, [fromLesson, sessionId, curriculumClassId, curriculumLessonId, returnTo]);
  const [refreshKey, setRefreshKey] = useState(0);
  const { data, error, connected, retry } = useSpeechAnalysis(
    sessionId,
    refreshKey,
  );
  const hasRedirected = useRef(false);

  const liveProgress = data?.progress;
  const stage =
    liveProgress?.stage ??
    (typeof data?.stage === "string" ? data.stage : undefined) ??
    (connected ? "processing" : "queued");
  const progress =
    typeof liveProgress?.progress === "number"
      ? Math.max(1, Math.min(100, liveProgress.progress))
      : typeof data?.progress === "number"
        ? Math.max(1, Math.min(100, data.progress))
        : 8;
  const message =
    liveProgress?.message ??
    (typeof data?.message === "string" ? data.message : undefined) ??
    "Analyzing your recording and preparing feedback...";
  const eventType =
    typeof data?.event_type === "string" ? data.event_type : undefined;
  const analysisReady =
    data?.analysis_ready === undefined ? false : Boolean(data.analysis_ready);
  const canOpenResults = eventType === "final_result" && analysisReady;

  useEffect(() => {
    if (!canOpenResults || hasRedirected.current) {
      return;
    }
    hasRedirected.current = true;
    router.replace(resultsUrl);
  }, [canOpenResults, router, resultsUrl]);

  return (
    <div className="space-y-4">
      {fromLesson ? (
        <ReturnToLesson className="w-fit" />
      ) : (
        <Button
          variant="outline"
          className="w-fit gap-2"
          onClick={() => router.push("/speech/coach")}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Speech Coach
        </Button>
      )}
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Processing Session
          </p>
          <h2 className="text-2xl font-semibold text-slate-900">
            Your speech is being graded
          </h2>
          <p className="text-sm text-slate-600">{message}</p>
        </div>

        <div className="mt-6 space-y-3">
          <Progress value={progress} className="h-2" />
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="capitalize">{stage.replace(/_/g, " ")}</span>
            <span>{Math.round(progress)}%</span>
          </div>
        </div>

        {error ? (
          <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <p className="font-medium">Stream disconnected</p>
            <p className="mt-1">{error}</p>
            <div className="mt-3 flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  retry();
                  setRefreshKey((prev) => prev + 1);
                }}
              >
                <Play className="mr-2 h-3.5 w-3.5" />
                Retry Stream
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => router.replace(resultsUrl)}
                disabled={!canOpenResults}
              >
                Open Results
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
