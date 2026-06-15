"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useConversation } from "@elevenlabs/react";
import { Alert } from "@instructure/ui";
import {
  ArrowLeft,
  Captions,
  Check,
  Copy,
  HelpCircle,
  Loader2,
  MicOff,
  Mic,
  PhoneOff,
  Settings2,
  Video,
  Volume2,
} from "lucide-react";

import { MicSelector } from "@/components/ui/mic-selector";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getInterviewTranscriptDecision,
  normalizeInterviewTranscriptText,
} from "@/lib/interview-transcript";
import { publicEnv } from "@/lib/env/public";
import { cn } from "@/lib/utils";
import type {
  InterviewMetadata,
  InterviewTranscriptMessage,
  InterviewRoleType,
} from "@/types/interview";

type Props = {
  sessionId: string;
  initialJobRole?: string;
  initialCluster?: string;
};

const AGENT_ID = publicEnv("NEXT_PUBLIC_ELEVENLABS_AGENT_ID");
const AGENT_END_CALL_TOOL_NAMES = [
  "end_call",
  "end_conversation",
  "end_interview",
  "end_session",
  "finish_interview",
  "complete_interview",
  "complete_call",
  "hang_up",
  "hangup",
  "terminate_call",
  "terminate_interview",
] as const;

type SessionResponse = {
  session?: {
    id: string;
    conversationId?: string | null;
    metadata?: InterviewMetadata | null;
    startedAt?: string | null;
    endedAt?: string | null;
    transcripts?: unknown;
  };
};

const normalizeTranscript = (
  entry: unknown,
): InterviewTranscriptMessage | null => {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return null;
  }
  const value = entry as Record<string, unknown>;
  const role = value.role;
  if (
    typeof value.id !== "string" ||
    typeof value.sessionId !== "string" ||
    typeof value.text !== "string"
  ) {
    return null;
  }
  if (role !== "user" && role !== "ai" && role !== "system") {
    return null;
  }
  return {
    id: value.id,
    sessionId: value.sessionId,
    role,
    text: normalizeInterviewTranscriptText(value.text),
    createdAt:
      typeof value.createdAt === "string"
        ? value.createdAt
        : new Date().toISOString(),
    offsetMs: typeof value.offsetMs === "number" ? value.offsetMs : null,
    turn: typeof value.turn === "number" ? value.turn : null,
  };
};

const normalizeAgentToolName = (value: string) =>
  value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const extractClientToolCall = (
  payload: unknown,
): {
  toolName: string | null;
  toolCallId: string | null;
  parameters: Record<string, unknown> | null;
} => {
  const root = asRecord(payload);
  const nested = asRecord(root?.client_tool_call);
  const container = nested ?? root;
  if (!container) {
    return { toolName: null, toolCallId: null, parameters: null };
  }

  const rawToolName =
    typeof container.tool_name === "string"
      ? container.tool_name
      : typeof container.toolName === "string"
        ? container.toolName
        : null;
  const rawToolCallId =
    typeof container.tool_call_id === "string"
      ? container.tool_call_id
      : typeof container.toolCallId === "string"
        ? container.toolCallId
        : null;

  return {
    toolName: rawToolName ? normalizeAgentToolName(rawToolName) : null,
    toolCallId: rawToolCallId,
    parameters: asRecord(container.parameters),
  };
};

const isAgentRequestedEndCall = (
  payload: unknown,
): {
  shouldEndCall: boolean;
  toolName: string | null;
  toolCallId: string | null;
  parameters: Record<string, unknown> | null;
} => {
  const toolCall = extractClientToolCall(payload);
  const { toolName, parameters } = toolCall;

  if (toolName && AGENT_END_CALL_TOOL_NAMES.includes(toolName as (typeof AGENT_END_CALL_TOOL_NAMES)[number])) {
    return { shouldEndCall: true, ...toolCall };
  }

  const normalizedToolName = toolName?.replace(/_/g, " ") ?? "";
  const looksLikeEndCallName =
    /(end|finish|close|terminate|hang ?up|complete)/i.test(normalizedToolName) &&
    /(call|conversation|interview|session)/i.test(normalizedToolName);

  const action =
    typeof parameters?.action === "string"
      ? normalizeAgentToolName(parameters.action)
      : null;
  const intent =
    typeof parameters?.intent === "string"
      ? normalizeAgentToolName(parameters.intent)
      : null;
  const explicitBoolean =
    parameters?.end_call === true ||
    parameters?.endConversation === true ||
    parameters?.end_interview === true ||
    parameters?.complete === true;
  const actionSignalsEnd =
    action === "end_call" ||
    action === "end_interview" ||
    intent === "end_call" ||
    intent === "end_interview";

  return {
    shouldEndCall: looksLikeEndCallName || explicitBoolean || actionSignalsEnd,
    ...toolCall,
  };
};

export function InterviewSessionClient({
  sessionId,
  initialJobRole,
  initialCluster,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [transcripts, setTranscripts] = useState<InterviewTranscriptMessage[]>(
    [],
  );
  const [status, setStatus] = useState("idle");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [cluster, setCluster] = useState(initialCluster ?? "global");
  const [jobRole, setJobRole] = useState(initialJobRole ?? "Customer Support");
  const [firstName, setFirstName] = useState("Taylor");
  const [lastName, setLastName] = useState("Morgan");
  const [industry, setIndustry] = useState<string | undefined>(undefined);
  const [targetRole, setTargetRole] = useState<string | undefined>(undefined);
  const [questionFocus, setQuestionFocus] = useState<string | undefined>(undefined);
  const [fromLesson, setFromLesson] = useState<boolean | undefined>(undefined);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [endedAt, setEndedAt] = useState<Date | null>(null);
  // Initialise to null so SSR and first client render match. The ticker
  // effect below seeds it on mount + every second.
  const [clockNow, setClockNow] = useState<number | null>(null);
  const [, setBillingSummary] = useState<{
    tokens?: number;
    durationMs?: number;
    billedAt?: string | null;
    error?: string | null;
  } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [selectedMic, setSelectedMic] = useState<string | undefined>(undefined);
  const [micMuted, setMicMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const startCallInFlightRef = useRef(false);
  const navigatedToScoreRef = useRef(false);
  const disconnectHandledRef = useRef(false);
  const conversationRef = useRef<{ endSession?: () => Promise<void> } | null>(
    null,
  );
  const recentMessageDedupRef = useRef<Map<string, number>>(new Map());
  const recentProviderMessageIdsRef = useRef<Map<string, number>>(new Map());
  const lastAudioPayloadRef = useRef<{ payload: string; at: number } | null>(
    null,
  );
  const transcriptScrollRef = useRef<HTMLDivElement | null>(null);
  const serverLocation = useMemo<
    "us" | "eu-residency" | "in-residency" | "global"
  >(() => {
    const value = cluster?.toLowerCase() ?? "global";
    if (value.includes("eu")) return "eu-residency";
    if (value.includes("in")) return "in-residency";
    if (value.includes("global")) return "global";
    return "us";
  }, [cluster]);

  useEffect(() => {
    const loadSession = async () => {
      const res = await fetch(`/api/interview/sessions/${sessionId}`);
      if (!res.ok) return;

      const data = (await res.json()) as SessionResponse;
      const session = data.session;
      if (!session) return;

      const metadata = (session.metadata ?? {}) as InterviewMetadata;
      const dynamicVariables = metadata.dynamicVariables ?? {};
      setCluster((prev) => dynamicVariables.cluster ?? prev);
      setJobRole((prev) => dynamicVariables.job_role ?? prev);
      setFirstName((prev) => dynamicVariables.first_name ?? prev);
      setLastName((prev) => dynamicVariables.last_name ?? prev);
      setIndustry((prev) => dynamicVariables.industry ?? prev);
      setTargetRole((prev) => dynamicVariables.target_role ?? prev);
      setQuestionFocus((prev) => dynamicVariables.question_focus ?? prev);
      if (dynamicVariables.from_lesson !== undefined) {
        setFromLesson(Boolean(dynamicVariables.from_lesson));
      }

      if (session.conversationId) {
        setConversationId(session.conversationId);
      }
      if (session.startedAt) setStartedAt(new Date(session.startedAt));
      if (session.endedAt) setEndedAt(new Date(session.endedAt));

      const billing =
        metadata.billing &&
        typeof metadata.billing === "object" &&
        !Array.isArray(metadata.billing)
          ? (metadata.billing as Record<string, unknown>)
          : null;
      const aiBilling =
        billing &&
        billing.aiInterview &&
        typeof billing.aiInterview === "object"
          ? (billing.aiInterview as Record<string, unknown>)
          : null;
      if (aiBilling) {
        setBillingSummary({
          tokens:
            typeof aiBilling.tokens === "number" ? aiBilling.tokens : undefined,
          durationMs:
            typeof aiBilling.durationMs === "number"
              ? aiBilling.durationMs
              : undefined,
          billedAt:
            typeof aiBilling.billedAt === "string" ? aiBilling.billedAt : null,
          error: typeof aiBilling.error === "string" ? aiBilling.error : null,
        });
      }

      const transcriptsPayload =
        Array.isArray(session.transcripts) && session.transcripts.length
          ? session.transcripts
              .map(normalizeTranscript)
              .filter((entry): entry is InterviewTranscriptMessage =>
                Boolean(entry),
              )
          : [];

      if (transcriptsPayload.length) {
        setTranscripts(transcriptsPayload);
      }
    };
    void loadSession();
  }, [sessionId]);

  const postJSON = async (url: string, body: unknown) => {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => undefined);
  };

  const postInterviewEvent = useCallback(
    async (type: string, payload: unknown) => {
      await postJSON(`/api/interview/sessions/${sessionId}/event`, {
        type,
        payload,
      });
    },
    [sessionId],
  );

  const postJSONStrict = async (url: string, body: unknown) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error(`Request failed (${response.status})`);
    }
  };

  const putJSON = async (url: string, body: unknown) => {
    await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => undefined);
  };

  const fetchSignedUrl = async () => {
    const response = await fetch("/api/interview/elevenlabs/signature", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentId: AGENT_ID,
        serverLocation,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      signedUrl?: string;
      error?: string;
    };

    if (!response.ok) {
      const message =
        response.status === 429
          ? "ElevenLabs rate limit reached. Please retry in a moment."
          : (payload?.error ??
            `Unable to fetch ElevenLabs signed url (HTTP ${response.status})`);
      throw new Error(message);
    }

    if (!payload?.signedUrl) {
      throw new Error("Missing ElevenLabs signed url");
    }

    return payload.signedUrl;
  };

  const upsertTranscript = (entry: InterviewTranscriptMessage) => {
    setTranscripts((prev) => {
      const normalizedEntry = {
        ...entry,
        text: normalizeInterviewTranscriptText(entry.text),
      };

      const exists = prev.find((p) => p.id === normalizedEntry.id);
      if (exists) return prev;

      const ordered = [...prev].sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
      const latest = ordered[ordered.length - 1] ?? null;
      const decision = latest
        ? getInterviewTranscriptDecision(
            {
              role: latest.role,
              text: latest.text,
              createdAt: latest.createdAt,
            },
            {
              role: normalizedEntry.role,
              text: normalizedEntry.text,
              createdAt: normalizedEntry.createdAt,
            },
          )
        : { action: "append" as const, text: normalizedEntry.text };

      if (latest && decision.action === "update") {
        return prev.map((item) =>
          item.id === latest.id
            ? {
                ...item,
                text: decision.text,
                offsetMs: normalizedEntry.offsetMs ?? item.offsetMs,
                turn: normalizedEntry.turn ?? item.turn,
              }
            : item,
        );
      }

      if (latest && decision.action === "ignore") {
        return prev;
      }

      return [...prev, normalizedEntry].sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    });
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1500);
      })
      .catch(() => setCopiedId(null));
  };

  const shouldSkipDuplicateMessage = (
    role: InterviewRoleType,
    text: string,
    providerMessageId?: string,
  ): boolean => {
    const normalized = normalizeInterviewTranscriptText(text);
    if (!normalized) {
      return true;
    }

    const now = Date.now();
    const key = `${role}:${normalized}`;
    const recent = recentMessageDedupRef.current;

    for (const [entryKey, ts] of recent.entries()) {
      if (now - ts > 20_000) {
        recent.delete(entryKey);
      }
    }

    const recentProviderMessageIds = recentProviderMessageIdsRef.current;
    for (const [entryKey, ts] of recentProviderMessageIds.entries()) {
      if (now - ts > 20_000) {
        recentProviderMessageIds.delete(entryKey);
      }
    }

    if (providerMessageId) {
      const lastSeenProviderMessageId =
        recentProviderMessageIds.get(providerMessageId);
      recentProviderMessageIds.set(providerMessageId, now);
      if (
        typeof lastSeenProviderMessageId === "number" &&
        now - lastSeenProviderMessageId < 20_000
      ) {
        return true;
      }
    }

    const lastSeen = recent.get(key);
    recent.set(key, now);

    return typeof lastSeen === "number" && now - lastSeen < 1_500;
  };

  const shouldSkipDuplicateAudio = (payload: string): boolean => {
    const now = Date.now();
    const last = lastAudioPayloadRef.current;
    if (last && last.payload === payload && now - last.at < 1_500) {
      return true;
    }
    lastAudioPayloadRef.current = { payload, at: now };
    return false;
  };

  const navigateToScore = useCallback(() => {
    if (navigatedToScoreRef.current) return;
    navigatedToScoreRef.current = true;
    const query = searchParams.toString();
    router.push(`/interview/${sessionId}/results${query ? `?${query}` : ""}`);
  }, [router, searchParams, sessionId]);

  const finalizeDisconnect = useCallback(
    async (source: string) => {
      if (disconnectHandledRef.current) return;
      disconnectHandledRef.current = true;
      setStatus("disconnected");
      setEndedAt(new Date());
      await postInterviewEvent("conversation_disconnected", { source });
      await postJSON(`/api/interview/sessions/${sessionId}/status`, {
        status: "completed",
      });
      navigateToScore();
    },
    [navigateToScore, postInterviewEvent, sessionId],
  );

  const handleAgentRequestedEndCall = useCallback(
    async (source: string, payload: unknown) => {
      await postInterviewEvent("agent_requested_end_call", {
        source,
        payload,
      });
      await conversationRef.current?.endSession?.().catch(() => undefined);
      await finalizeDisconnect(source);
    },
    [finalizeDisconnect, postInterviewEvent],
  );

  const clientTools = useMemo(
    () =>
      Object.fromEntries(
        AGENT_END_CALL_TOOL_NAMES.map((toolName) => [
          toolName,
          async (parameters: Record<string, unknown>) => {
            await handleAgentRequestedEndCall(`client_tool:${toolName}`, {
              client_tool_call: {
                tool_name: toolName,
                parameters,
              },
            });
            return "Interview session ended.";
          },
        ]),
      ) as Record<
        string,
        (parameters: Record<string, unknown>) => Promise<string>
      >,
    [handleAgentRequestedEndCall],
  );

  const conversation = useConversation({
    serverLocation,
    clientTools,
    onConnect: async () => {
      setStatus("connected");
      await postJSON(`/api/interview/sessions/${sessionId}/status`, {
        status: "active",
      });
    },
    onDisconnect: async () => {
      await finalizeDisconnect("sdk_onDisconnect");
    },
    onMessage: async (message) => {
      const providerMessage = message as {
        source?: string;
        message?: string;
        id?: string;
        messageId?: string;
      };
      const role: InterviewRoleType =
        providerMessage.source === "user" ? "user" : "ai";
      const normalizedText = normalizeInterviewTranscriptText(
        providerMessage.message ?? "",
      );
      const providerMessageId =
        typeof providerMessage.messageId === "string"
          ? providerMessage.messageId
          : typeof providerMessage.id === "string"
            ? providerMessage.id
            : undefined;
      if (!normalizedText) {
        return;
      }
      if (
        shouldSkipDuplicateMessage(role, normalizedText, providerMessageId)
      ) {
        return;
      }
      const id = crypto.randomUUID();
      const entry: InterviewTranscriptMessage = {
        id,
        sessionId,
        role,
        text: normalizedText,
        createdAt: new Date().toISOString(),
      };
      upsertTranscript(entry);
      await postJSON(`/api/interview/sessions/${sessionId}/message`, {
        role,
        content: normalizedText,
        messageId: providerMessageId,
      });
    },
    onError: async (error) => {
      setError(error ?? "Conversation error");
      await postInterviewEvent("error", { message: error });
    },
    onAudio: async (payload) => {
      if (typeof payload === "string" && shouldSkipDuplicateAudio(payload)) {
        return;
      }
      await postInterviewEvent("audio", payload);
    },
    onModeChange: async (mode) => {
      await postInterviewEvent("mode", mode);
    },
    onStatusChange: async (state) => {
      setStatus(state.status);
      await postInterviewEvent("status", state);
      if (state.status === "disconnected") {
        await finalizeDisconnect("sdk_onStatusChange");
      }
    },
    onCanSendFeedbackChange: async (canSend) => {
      await postInterviewEvent("canSendFeedback", canSend);
    },
    onDebug: async (debug) => {
      await postInterviewEvent("debug", debug);
    },
    onUnhandledClientToolCall: async (payload) => {
      await postInterviewEvent("unhandledTool", payload);
      const endCallRequest = isAgentRequestedEndCall(payload);
      if (endCallRequest.shouldEndCall) {
        await handleAgentRequestedEndCall(
          `unhandled_client_tool:${endCallRequest.toolName ?? "unknown"}`,
          payload,
        );
      }
    },
    onVadScore: async (score) => {
      // VAD telemetry intentionally disabled: it is high-frequency and noisy,
      // and it does not need to be persisted for interview sessions.
      void score;
      return;
    },
  });

  useEffect(() => {
    conversationRef.current = conversation;
  }, [conversation]);

  useEffect(() => {
    return () => {
      conversationRef.current?.endSession?.().catch(() => undefined);
      const stream = cameraStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = null;
      }
      setCameraActive(false);
    };
  }, []);

  useEffect(() => {
    if (!conversation?.changeInputDevice || !selectedMic) return;
    if (status !== "connected") return;
    conversation
      .changeInputDevice({
        inputDeviceId: selectedMic,
        format: "pcm",
        sampleRate: 0,
      })
      .catch(() => undefined);
  }, [conversation, selectedMic, status]);

  useEffect(() => {
    if (conversation) {
      conversation.micMuted = micMuted;
    }
  }, [conversation, micMuted]);

  const orderedTranscripts = useMemo(
    () =>
      [...transcripts].sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      ),
    [transcripts],
  );
  const hasExistingConversation =
    Boolean(conversationId) || orderedTranscripts.length > 0;

  const lastTranscriptLine = orderedTranscripts[orderedTranscripts.length - 1]?.text ?? "";

  useEffect(() => {
    const warning =
      "Leaving will end this call, still consume credits, and you'll need to start a new session.";

    if (status === "connected" || status === "connecting") {
      const handler = (event: BeforeUnloadEvent) => {
        event.preventDefault();
        event.returnValue = warning;
        return warning;
      };
      window.addEventListener("beforeunload", handler);
      return () => {
        window.removeEventListener("beforeunload", handler);
      };
    }
  }, [status]);

  const enableCameraPreview = useCallback(async () => {
    try {
      const existingStream = cameraStreamRef.current;
      if (existingStream) {
        if (videoRef.current) {
          videoRef.current.srcObject = existingStream;
          videoRef.current.muted = true;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraActive(true);
        setCameraError(null);
        return true;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      cameraStreamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraActive(true);
      setCameraError(null);
      return true;
    } catch {
      setCameraActive(false);
      setCameraError("Unable to access camera preview.");
      return false;
    }
  }, []);

  useEffect(() => {
    void enableCameraPreview();
  }, [enableCameraPreview]);

  useEffect(() => {
    if (!startedAt || endedAt) return;

    setClockNow(Date.now());
    const intervalId = window.setInterval(() => {
      setClockNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [startedAt, endedAt]);

  useEffect(() => {
    const el = transcriptScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    // TODO: preserve scroll position when reviewing earlier messages
  }, [orderedTranscripts]);

  const startCall = async () => {
    if (!conversation?.startSession) return;
    if (startCallInFlightRef.current) return;
    startCallInFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      setStatus("connecting");
      setStartedAt(new Date());
      disconnectHandledRef.current = false;
      navigatedToScoreRef.current = false;
      recentMessageDedupRef.current.clear();
      recentProviderMessageIdsRef.current.clear();
      lastAudioPayloadRef.current = null;
      const signedUrl = await fetchSignedUrl();
      const dynamicVars: Record<string, string | number | boolean> = {
        first_name: firstName,
        last_name: lastName,
        job_role: jobRole,
        cluster,
      };
      if (industry) dynamicVars.industry = industry;
      if (targetRole) dynamicVars.target_role = targetRole;
      if (questionFocus) dynamicVars.question_focus = questionFocus;
      if (fromLesson !== undefined) dynamicVars.from_lesson = fromLesson;

      const id = await conversation.startSession({
        signedUrl,
        connectionType: "websocket",
        userId: sessionId,
        dynamicVariables: dynamicVars,
      });
      setConversationId(id);
      await putJSON(`/api/interview/sessions/${sessionId}`, {
        conversationId: id,
        metadata: {
          dynamicVariables: dynamicVars,
        },
      });
      await postJSON(`/api/interview/sessions/${sessionId}/status`, {
        status: "active",
      });
      if (!cameraActive) {
        await enableCameraPreview();
      }
    } catch (err) {
      const isRateLimit =
        err instanceof Error &&
        /rate|limit|quota|429|concurrency|exceeded/i.test(err.message ?? "");
      setError(
        isRateLimit
          ? "Due to heavy AI interview usage, please retry once requests are lower."
          : err instanceof Error
            ? err.message
            : "Unable to start call",
      );
      setStatus("idle");
    } finally {
      startCallInFlightRef.current = false;
      setLoading(false);
    }
  };

  const endCall = async () => {
    if (!conversation?.endSession) return;
    setEnding(true);
    setError(null);
    try {
      await conversation.endSession();

      await postJSONStrict(`/api/interview/sessions/${sessionId}/event`, {
        type: "conversation_end",
        payload: {
          source: "end_button",
          endedAt: new Date().toISOString(),
        },
      });
      await finalizeDisconnect("end_button");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to end call");
    } finally {
      setEnding(false);
    }
  };

  const toggleMute = () => {
    const next = !micMuted;
    setMicMuted(next);
    if (conversation) {
      conversation.micMuted = next;
    }
  };

  // ─── derived display helpers ────────────────────────────────────────────────
  const isConnected = status === "connected";
  const isConnecting = status === "connecting";
  const isLive = isConnected || isConnecting;

  const aiTurns = useMemo(
    () => orderedTranscripts.filter((t) => t.role === "ai"),
    [orderedTranscripts],
  );
  const currentQuestionText =
    aiTurns[aiTurns.length - 1]?.text ?? null;
  const currentQuestionNumber = Math.max(1, aiTurns.length);
  const TARGET_QUESTION_COUNT = 5;
  const questionPips = Array.from({ length: TARGET_QUESTION_COUNT }, (_, i) => {
    const idx = i + 1;
    if (idx < currentQuestionNumber) return "done" as const;
    if (idx === currentQuestionNumber) return "current" as const;
    return "todo" as const;
  });

  const userTurns = useMemo(
    () => orderedTranscripts.filter((t) => t.role === "user"),
    [orderedTranscripts],
  );
  const userWordCount = useMemo(() => {
    return userTurns
      .map((t) => t.text.trim().split(/\s+/).filter(Boolean).length)
      .reduce((a, b) => a + b, 0);
  }, [userTurns]);
  const elapsedSeconds = useMemo(() => {
    if (!startedAt) return 0;
    // While clockNow is still null (pre-mount / SSR), the wall-clock side of
    // the calculation hasn't ticked yet — show 0 so the count-up animates
    // up from a stable baseline rather than from a server-time delta.
    const endTime = endedAt
      ? endedAt.getTime()
      : clockNow ?? startedAt.getTime();
    return Math.max(0, Math.floor((endTime - startedAt.getTime()) / 1000));
  }, [startedAt, endedAt, clockNow]);
  const wpm =
    elapsedSeconds > 0 ? Math.round((userWordCount / elapsedSeconds) * 60) : 0;
  const fillerCount = useMemo(() => {
    const fillerRe = /\b(um+|uh+|er+|like|you know|sort of|kind of)\b/gi;
    return userTurns.reduce((acc, t) => {
      const matches = t.text.match(fillerRe);
      return acc + (matches ? matches.length : 0);
    }, 0);
  }, [userTurns]);
  const elapsedClock = (() => {
    const m = Math.floor(elapsedSeconds / 60);
    const s = elapsedSeconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  })();

  const [captionsOn, setCaptionsOn] = useState(true);
  const [volumeOn, setVolumeOn] = useState(true);

  const handleExit = () => {
    if (status === "connected" || status === "connecting") {
      if (!window.confirm("Leaving will end the active call. Continue?")) return;
      endCall().catch(() => {});
    }
    router.push("/interview");
  };

  return (
    <div className="flex min-h-0 flex-col gap-3.5">
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-5 rounded-canvas-lg border border-[#E1E5E8] bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
        <div className="inline-flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 rounded-canvas-sm border border-[#E1E5E8] bg-white px-3 py-1.5 text-[13px] font-bold text-[#2D3B45] hover:bg-[#F2F4F4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Exit
          </button>
          {isLive && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBE6E9] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#E0061F]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E0061F] animate-pulse" aria-hidden />
              {isConnecting ? "Connecting" : "Live"}
            </span>
          )}
          {isConnected && (
            <span className="inline-flex items-center rounded-full bg-[#D8F0DD] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#03893D]">
              Active
            </span>
          )}
          {jobRole && (
            <span className="hidden max-w-[16rem] items-center rounded-full bg-[#E6F1FB] px-3 py-1 text-center text-[11px] font-bold uppercase leading-[1.2] tracking-wider text-[#0E68B3] whitespace-normal break-words sm:inline-flex md:max-w-[24rem] xl:max-w-[32rem]">
              {jobRole}
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 min-w-0 justify-center">
          <div className="inline-flex items-center gap-2.5 min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780] whitespace-nowrap">
              Question
            </span>
            <div className="flex gap-1">
              {questionPips.map((state, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1.5 w-6 rounded-full transition-colors",
                    state === "done" && "bg-[#0E68B3]",
                    state === "current" && "bg-gradient-to-r from-[#0E68B3] from-60% to-[#E1E5E8] to-60%",
                    state === "todo" && "bg-[#E1E5E8]",
                  )}
                />
              ))}
            </div>
            <span className="text-[13px] font-bold text-[#2D3B45] tabular-nums whitespace-nowrap">
              {currentQuestionNumber}{" "}
              <span className="font-normal text-[#6B7780]">/ {TARGET_QUESTION_COUNT}</span>
            </span>
          </div>

          <div className="hidden md:inline-flex items-baseline gap-2 rounded-canvas-sm bg-[#F2F4F4] px-3 py-1.5 font-mono">
            <span className="text-base font-bold text-[#2D3B45] tabular-nums">
              {elapsedClock}
            </span>
            <span className="text-[11px] text-[#6B7780]">/ ~06:00</span>
          </div>
        </div>

        <div className="inline-flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Interview tips"
                className="inline-flex items-center justify-center w-8 h-8 rounded-canvas-sm border border-[#E1E5E8] bg-white text-[#6B7780] hover:bg-[#F2F4F4]"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" align="end" className="max-w-[280px]">
              <div className="space-y-1.5 text-left">
                <p className="text-[12px] font-bold uppercase tracking-wider">
                  Interview tips
                </p>
                <p className="text-[12px] leading-snug">
                  Anchor every answer with <b>STAR</b> — Situation, Task,
                  Action, Result. Lead with a concrete number whenever you
                  can.
                </p>
                <p className="text-[12px] leading-snug">
                  Aim for ~90 seconds per answer. Take one breath before you
                  start — clarity beats speed.
                </p>
              </div>
            </TooltipContent>
          </Tooltip>
          {isLive && (
            <button
              type="button"
              onClick={endCall}
              disabled={ending}
              className="inline-flex items-center gap-1.5 rounded-canvas-sm bg-[#E0061F] px-3.5 py-1.5 text-[13px] font-bold text-white hover:bg-[#C00018] disabled:opacity-60"
            >
              {ending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <PhoneOff className="w-3.5 h-3.5" />
              )}
              End session
            </button>
          )}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1.55fr)_minmax(20rem,0.85fr)]">

        <div className="flex flex-col gap-3.5 min-w-0 min-h-0">

          <div
            className="relative overflow-hidden rounded-canvas-lg aspect-video bg-[#0a121e]"
            style={{ boxShadow: "0 12px 32px -18px rgba(15,27,42,0.5), 0 1px 2px rgba(15,27,42,0.06)" }}
          >
            <div className="absolute inset-0 bg-[#0a121e]" />
            <video
              ref={videoRef}
              className="absolute inset-0 z-0 h-full w-full object-cover"
              autoPlay
              playsInline
              muted
            />
            {!cameraActive && !isLive && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0a121e]/85 px-4 text-center text-[13px] text-white/70">
                {cameraError ?? "Allow camera access to enable live preview."}
              </div>
            )}

            {!isLive && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 px-4 text-center">
                <div className="text-[11px] font-bold uppercase tracking-wider text-white/70">
                  Ready when you are
                </div>
                <button
                  type="button"
                  onClick={startCall}
                  disabled={loading || isConnecting}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0E68B3] px-6 py-3 text-[16px] font-bold text-white shadow-[0_8px_24px_-8px_rgba(14,104,179,0.65)] hover:bg-[#08538E] disabled:opacity-60"
                >
                  {loading || isConnecting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Connecting…
                    </>
                  ) : (
                    <>
                      <Video className="w-4 h-4" />{" "}
                      {hasExistingConversation
                        ? "Continue interview"
                        : "Start interview"}
                    </>
                  )}
                </button>
                <p className="text-[13px] text-white/70 max-w-[24rem]">
                  {hasExistingConversation
                    ? `Jamil will continue with ${jobRole}.`
                    : `Jamil will open with a question for ${jobRole}.`}
                </p>
                {error && (
                  <p className="text-[13px] font-bold text-[#FCA5A5] max-w-md">
                    {error}
                  </p>
                )}
              </div>
            )}

            <div className="absolute top-3.5 left-3.5 z-20 flex gap-2">
              {isLive && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 border border-white/10 backdrop-blur text-white text-[11px] font-bold tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E0061F] animate-pulse" />
                  REC
                </span>
              )}
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-black/55 border border-white/10 backdrop-blur text-white text-[11px] font-bold font-mono tracking-wider">
                {elapsedClock}
              </span>
              {cameraActive && (
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-black/55 border border-white/10 backdrop-blur text-white text-[11px] font-bold tracking-wider">
                  1080p · ON
                </span>
              )}
            </div>

            <div
              className="absolute top-3.5 right-3.5 z-20 w-[9.5rem] rounded-canvas-lg border border-white/20 p-3 pt-3 pb-2.5 text-white"
              style={{
                background:
                  "linear-gradient(160deg, rgba(107,76,216,0.85), rgba(74,47,176,0.95))",
                boxShadow: "0 12px 28px -12px rgba(74,47,176,0.45)",
              }}
            >
              <div className="flex items-center gap-1.5 mb-2 text-[11px] font-bold uppercase tracking-wider text-white/85">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] shadow-[0_0_0_3px_rgba(74,222,128,0.25)]" />
                Interviewer
              </div>
              <div className="mb-2 flex justify-center">
                <div className="relative h-12 w-12 overflow-hidden rounded-full border-2 border-white/50 shadow-[0_6px_18px_-8px_rgba(15,27,42,0.75)]">
                  <Image
                    src="/images/about/jamil-thorne.png"
                    alt="Jamil Thorne"
                    width={48}
                    height={48}
                    className="h-full w-full object-cover object-center"
                  />
                </div>
              </div>
              <div className="text-center text-sm font-bold leading-tight">Jamil</div>
              <div className="text-center text-[11px] text-white/75 mt-0.5">
                Senior · {cluster}
              </div>
              <div className="mt-2 flex items-center justify-center gap-[3px] h-4">
                {[30, 60, 90, 70, 45, 80, 35].map((h, i) => (
                  <span
                    key={i}
                    className="w-[3px] rounded-full bg-white/85"
                    style={{
                      height: `${h}%`,
                      animation: `live-pip-wave 1.1s ease-in-out ${i * 0.1}s infinite`,
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="absolute bottom-3.5 left-3.5 z-20 inline-flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-black/55 border border-white/10 backdrop-blur text-white text-xs">
              <span className="w-[1.375rem] h-[1.375rem] rounded-full inline-flex items-center justify-center font-bold text-[10px] bg-gradient-to-br from-[#FFC454] to-[#F08A3E] text-[#4A2A00]">
                {(firstName?.[0] ?? "Y").toUpperCase()}
              </span>
              <b className="font-bold">
                {firstName} {lastName}
              </b>
              · You
            </div>

            <style jsx>{`
              @keyframes live-pip-wave {
                0%, 100% { transform: scaleY(0.4); }
                50% { transform: scaleY(1); }
              }
            `}</style>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-canvas-lg border border-[#E1E5E8] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
            <div className="inline-flex items-center gap-2">
              <ControlButton
                pressed={!micMuted}
                onClick={toggleMute}
                ariaLabel={micMuted ? "Unmute microphone" : "Mute microphone"}
                label="Mic"
                icon={micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              />
              <ControlButton
                pressed={cameraActive}
                onClick={() => {
                  if (!cameraActive) void enableCameraPreview();
                }}
                ariaLabel="Camera"
                label="Camera"
                icon={<Video className="w-4 h-4" />}
              />
              <ControlButton
                pressed={captionsOn}
                onClick={() => setCaptionsOn((v) => !v)}
                ariaLabel="Captions"
                label="Captions"
                icon={<Captions className="w-4 h-4" />}
              />
              <ControlButton
                pressed={volumeOn}
                onClick={() => setVolumeOn((v) => !v)}
                ariaLabel="Volume"
                icon={<Volume2 className="w-4 h-4" />}
              />
              <ControlButton
                pressed={showSettings}
                onClick={() => setShowSettings((v) => !v)}
                ariaLabel="Mic settings"
                icon={<Settings2 className="w-4 h-4" />}
              />
            </div>
            <div className="inline-flex items-center gap-2">
              {isLive && (
                <button
                  type="button"
                  onClick={endCall}
                  disabled={ending}
                  aria-label="End call"
                  className="inline-flex items-center gap-1.5 rounded-canvas-sm bg-[#E0061F] px-3 py-2 text-[13px] font-bold text-white hover:bg-[#C00018] disabled:opacity-60"
                >
                  {ending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <PhoneOff className="w-4 h-4" />
                  )}
                  End
                </button>
              )}
            </div>
          </div>

          {showSettings && (
            <div className="rounded-canvas-md border border-[#E1E5E8] bg-[#F2F4F4] p-3">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
                Microphone input
              </p>
              <MicSelector
                value={selectedMic}
                onValueChange={setSelectedMic}
                muted={micMuted}
                onMutedChange={(muted) => {
                  setMicMuted(muted);
                  if (conversation) conversation.micMuted = muted;
                }}
                disabled={isConnecting || status === "disconnected"}
                className="w-full"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <MetaTile
              accent="#0E68B3"
              value={elapsedClock}
              label="Elapsed"
              icon={
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              }
            />
            <MetaTile
              accent="#6B4CD8"
              value={userWordCount.toString()}
              label="Words spoken"
              icon={
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              }
            />
            <MetaTile
              accent="#03893D"
              value={
                <>
                  {wpm || "—"}
                  <span className="text-[11px] text-[#6B7780] font-normal ml-1">WPM</span>
                </>
              }
              label={wpm > 0 ? "Pace · steady" : "Pace · awaiting speech"}
              icon={
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 3v18h18" />
                  <polyline points="7 14 11 10 15 14 21 8" />
                </svg>
              }
            />
            <MetaTile
              accent="#F59E0B"
              value={fillerCount.toString()}
              label="Filler words"
              icon={
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 8v4M12 16h.01" />
                </svg>
              }
            />
          </div>

          {/* Current question + STAR coaching scaffold + recent questions */}
          <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)] overflow-hidden">
            <div className="grid gap-0 md:grid-cols-[1.4fr_1fr]">
              {/* Left: current question */}
              <div className="border-b border-[#E1E5E8] p-4 md:border-b-0 md:border-r">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        isConnected
                          ? "bg-[#03893D]"
                          : isConnecting
                            ? "bg-[#F59E0B] animate-pulse"
                            : "bg-[#9AA3AD]",
                      )}
                    />
                    {isConnected
                      ? "Jamil is asking"
                      : isConnecting
                        ? "Connecting"
                        : "Waiting to start"}
                  </span>
                  <span className="text-[11px] font-bold tabular-nums text-[#6B7780]">
                    Q{currentQuestionNumber}
                    <span className="font-normal"> / {TARGET_QUESTION_COUNT}</span>
                  </span>
                </div>
                <p className="mt-2 text-[15px] font-semibold leading-snug text-[#2D3B45]">
                  {currentQuestionText
                    ? currentQuestionText
                    : isConnected
                      ? "Listening for Jamil's next question…"
                      : `Press Start interview to begin. Jamil will open with a question for ${jobRole || "your role"}.`}
                </p>
              </div>

              {/* Right: STAR scaffold reference */}
              <div className="p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
                  Answer scaffold · STAR
                </span>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <StarChip letter="S" label="Situation" hint="Where & when" />
                  <StarChip letter="T" label="Task" hint="Your goal" />
                  <StarChip letter="A" label="Action" hint="What you did" />
                  <StarChip letter="R" label="Result" hint="Measurable impact" />
                </div>
              </div>
            </div>

            {/* Bottom: recent questions list (real, from aiTurns) */}
            {aiTurns.length > 1 ? (
              <div className="border-t border-[#E1E5E8] bg-[#FAFBFD] px-4 py-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
                  Earlier questions ({aiTurns.length - 1})
                </span>
                <ul className="mt-1.5 space-y-1">
                  {aiTurns.slice(0, -1).slice(-3).map((turn, i, arr) => {
                    const absoluteIndex = aiTurns.length - 1 - arr.length + i + 1;
                    return (
                      <li
                        key={turn.id}
                        className="flex items-start gap-2 text-[12px] leading-snug text-[#6B7780]"
                      >
                        <span className="mt-[3px] inline-block w-5 shrink-0 text-right font-bold tabular-nums text-[#9AA3AD]">
                          Q{absoluteIndex}
                        </span>
                        <span className="line-clamp-1 text-[#2D3B45]">{turn.text}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </section>

        </div>

        <div className="flex flex-col min-h-0">
          <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-canvas-lg border border-[#E1E5E8] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
            <div className="flex items-center justify-between border-b border-[#E1E5E8] bg-gradient-to-b from-white to-[#FAFBFD] px-3.5 py-3">
              <h3 className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[#0E68B3]">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                Live transcript
                <span className="ml-1 inline-flex items-center px-1.5 py-0 rounded-full bg-[#E6F1FB] text-[#0E68B3] text-[10px] font-bold">
                  {orderedTranscripts.length} turn{orderedTranscripts.length === 1 ? "" : "s"}
                </span>
              </h3>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">{isConnected ? "Auto-scroll" : "Idle"}</span>
            </div>

            <div aria-live="polite" aria-atomic="false" className="sr-only">
              {lastTranscriptLine}
            </div>

            <div
              ref={transcriptScrollRef}
              className="flex-1 min-h-[22rem] overflow-y-auto p-3.5"
            >
              {orderedTranscripts.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-[13px] text-[#6B7780] px-4">
                  {isConnected
                    ? "Listening — your transcript will appear here."
                    : isConnecting
                    ? "Connecting to Jamil…"
                    : "Press Start interview to begin."}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {orderedTranscripts.map((turn) => {
                    const isUser = turn.role === "user";
                    return (
                      <div
                        key={turn.id}
                        className="grid gap-2.5 items-start group"
                        style={{ gridTemplateColumns: "1.875rem 1fr" }}
                      >
                        <div
                          className={cn(
                            "w-[1.875rem] h-[1.875rem] rounded-full inline-flex items-center justify-center font-bold text-[11px]",
                            isUser
                              ? "bg-gradient-to-br from-[#FFC454] to-[#F08A3E] text-[#4A2A00]"
                              : "bg-gradient-to-br from-[#6B4CD8] to-[#4A2FB0] text-white",
                          )}
                        >
                          {isUser ? (firstName?.[0] ?? "Y").toUpperCase() : "J"}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-0.5 text-[11px] text-[#6B7780]">
                            <b
                              className={cn(
                                "font-bold uppercase tracking-wider text-[11px]",
                                isUser ? "text-[#2D3B45]" : "text-[#4A2FB0]",
                              )}
                            >
                              {isUser ? "You" : "Jamil"}
                            </b>
                          </div>
                          <div
                            className={cn(
                              "px-3 py-2.5 rounded-[10px] text-[13px] leading-[1.5] text-[#2D3B45]",
                              isUser
                                ? "bg-[#FFF8EC] border-r-2 border-r-[#F08A3E]"
                                : "bg-[#F4F1FD] border-l-2 border-l-[#6B4CD8]",
                            )}
                            style={
                              isUser
                                ? { borderTopRightRadius: "0.25rem" }
                                : { borderTopLeftRadius: "0.25rem" }
                            }
                          >
                            {turn.text}
                          </div>
                        </div>
                        {!isUser && (
                          <button
                            type="button"
                            className="hidden"
                            onClick={() => handleCopy(turn.id, turn.text)}
                            aria-label="Copy message"
                          >
                            {copiedId === turn.id ? (
                              <Check className="h-3.5 w-3.5 text-[#006314]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {error && (
              <Alert variant="error" margin="small">
                {error}
              </Alert>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}


function ControlButton({
  pressed,
  onClick,
  ariaLabel,
  label,
  icon,
  disabled,
}: {
  pressed: boolean;
  onClick: () => void;
  ariaLabel: string;
  label?: string;
  icon: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={ariaLabel}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-canvas-sm border bg-white px-2.5 h-10 text-[#2D3B45] hover:bg-[#F2F4F4]",
        pressed
          ? "border-[#0E68B3] bg-[#E6F1FB] text-[#0E68B3]"
          : "border-[#E1E5E8]",
        disabled && "opacity-50 cursor-not-allowed",
      )}
    >
      {icon}
      {label && <span className="text-[13px] font-bold hidden sm:inline">{label}</span>}
    </button>
  );
}

function MetaTile({
  accent,
  value,
  label,
  icon,
}: {
  accent: string;
  value: React.ReactNode;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-canvas-md border border-[#E1E5E8] bg-white px-3 py-2.5">
      <span
        className="w-8 h-8 rounded-canvas-sm inline-flex items-center justify-center flex-shrink-0 bg-[#F2F4F4]"
        style={{ color: accent }}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <div className="text-[16px] font-bold leading-tight text-[#2D3B45] tabular-nums">
          {value}
        </div>
        <div className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7780] truncate">
          {label}
        </div>
      </div>
    </div>
  );
}

function StarChip({
  letter,
  label,
  hint,
}: {
  letter: string;
  label: string;
  hint: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-canvas-md border border-[#E1E5E8] bg-[#FAFBFD] px-2.5 py-2">
      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0E68B3] text-[12px] font-bold leading-none text-white">
        {letter}
      </span>
      <div className="min-w-0">
        <div className="text-[12px] font-bold leading-tight text-[#2D3B45]">
          {label}
        </div>
        <div className="text-[10px] leading-tight text-[#6B7780] truncate">
          {hint}
        </div>
      </div>
    </div>
  );
}

