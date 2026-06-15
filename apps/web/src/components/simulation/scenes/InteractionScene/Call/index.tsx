"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { useReward } from "react-rewards";

import { getSession } from "@/lib/auth/client";
import { publicEnv } from "@/lib/env/public";
import { unlockInteractionAudio } from "@/lib/speech/audio-unlock";
import type {
  BudgetWarningEvent,
  InteractionSceneObjective,
  InteractionSessionDescriptor,
  InteractionStreamEvent,
  SessionCompleteEvent,
} from "@/types/interactions";
import type {
  InteractionWsClientMessage,
  InteractionWsServerMessage,
} from "@/types/simulations/interaction-scene/ws";

import { Alert } from "@instructure/ui";
import { ErrorBanner } from "./components/Banners";
import { ControlBar } from "./components/ControlBar";
import { HeaderBar } from "./components/HeaderBar";
import { ObjectivesPanel } from "./components/ObjectivesPanel";
import { PermissionOverlay } from "./components/PermissionOverlay";
import { TranscriptList } from "./components/TranscriptList";
import { useCallTimer } from "./hooks/useCallTimer";
import { useInteractionConnection } from "./hooks/useInteractionConnection";
import { useInteractionLiveKitRoom } from "./hooks/useInteractionLiveKitRoom";
import { useMicrophonePermissions } from "./hooks/useMicrophonePermissions";
import { useTranscriptAutoscroll } from "./hooks/useTranscriptAutoscroll";
import {
  createInitialLiveCallUIState,
  reduceLiveCallUIState,
} from "./live-call-state";
import type {
  ConversationMessage,
  InteractionCallCompletion,
  ObjectiveProgress,
  ObjectiveState,
  Persona,
} from "./types";
import {
  buildMessageId,
  mergeConversationMessages,
  normalizeTimestampMs,
  resolveAudioUrl,
  sanitizeTranscriptText,
} from "./utils";

type AgentState =
  | "initializing"
  | "idle"
  | "listening"
  | "thinking"
  | "speaking";

type RecorderState =
  | "idle"
  | "initializing"
  | "listening"
  | "speaking"
  | "processing"
  | "error";

type SnapshotHistoryMessage = {
  id?: string;
  turnId?: string;
  speaker: "user" | "agent" | string;
  turnSequence: number;
  text: string;
  timestamp?: number;
  audioUrl?: string;
  voiceId?: string;
};

const EXIT_CONFIRM_MESSAGE = "Are you sure you want to leave this call?";

function parseStartedAtMs(value: string | null | undefined) {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : Date.now();
}

interface CallProps {
  sceneId: string;
  persona: Persona;
  title: string;
  objectives: InteractionSceneObjective[];
  limits?: {
    maxTurns: number;
    maxDurationSec: number;
  };
  onComplete: (state: InteractionCallCompletion) => Promise<void> | void;
  onCancel: () => void;
}

export function Call({
  sceneId,
  persona,
  title,
  objectives,
  limits,
  onComplete,
  onCancel,
}: CallProps) {
  const [uiState, dispatchUI] = useReducer(
    reduceLiveCallUIState,
    undefined,
    createInitialLiveCallUIState,
  );
  const [objectiveState, setObjectiveState] = useState<ObjectiveProgress>(() =>
    Object.fromEntries(
      objectives.map((objective) => [
        objective.id ?? objective.label,
        { status: "pending", label: objective.label },
      ]),
    ),
  );
  const [budgetWarning, setBudgetWarning] = useState<BudgetWarningEvent | null>(
    null,
  );
  const [pendingHintTurnSequence, setPendingHintTurnSequence] = useState<
    number | null
  >(null);
  const [turns, setTurns] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [agentState, setAgentState] = useState<AgentState>("initializing");
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [sessionDescriptor, setSessionDescriptor] =
    useState<InteractionSessionDescriptor | null>(null);
  const [wsState, setWsState] = useState<
    "connecting" | "ready" | "closed" | "error"
  >("connecting");
  const [connectionCount, setConnectionCount] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [livekitTransportConnected, setLivekitTransportConnected] =
    useState(false);
  const [focusedMessageId, setFocusedMessageId] = useState<string | null>(null);

  const resolveAudioUrlFn = useCallback(resolveAudioUrl, []);
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const turnsRef = useRef(0);
  const disconnectRef = useRef<() => void>(() => undefined);
  const userTurnTimestampRef = useRef<Record<number, number>>({});
  const activeAgentTurnSequenceRef = useRef(0);
  const streamingAgentTurnSequenceRef = useRef<number | null>(null);
  const handleServerMessageRef = useRef<
    (payload: InteractionWsServerMessage) => void
  >(() => undefined);
  const safeSendRef = useRef<(message: InteractionWsClientMessage) => void>(
    () => undefined,
  );
  const allowNavigationRef = useRef(false);
  const handlingPopRef = useRef(false);
  const suppressDisconnectRef = useRef(false);
  const resumeCueSessionIdRef = useRef<string | null>(null);
  const resumeCueAudioRef = useRef<HTMLAudioElement | null>(null);

  const microphoneConstraints = useMemo<MediaTrackConstraints>(
    () => ({
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: false,
    }),
    [],
  );
  const {
    status: micPermissionStatus,
    loading: micPermissionLoading,
    request: requestMicrophoneAccess,
    buttonLabel: permissionButtonLabel,
    overlayVisible: showPermissionOverlay,
  } = useMicrophonePermissions(microphoneConstraints);

  const callDuration = useCallTimer(
    sessionStarted || Boolean(sessionDescriptor),
    startedAtRef,
  );

  const remainingTurns =
    limits && typeof limits.maxTurns === "number"
      ? Math.max(limits.maxTurns - turns, 0)
      : null;
  const showTurnCap =
    typeof remainingTurns === "number" ? remainingTurns <= 3 : false;

  useTranscriptAutoscroll({
    messages: uiState.messages,
    hint: uiState.hint,
    budgetWarning,
    errorMessage: uiState.connectionLost ? "connection-lost" : errorMessage,
    scrollViewportRef,
  });

  const mapHistoryMessages = useCallback(
    (history: SnapshotHistoryMessage[]): ConversationMessage[] =>
      history
        .map((item) => {
          const speaker: "agent" | "user" =
            item.speaker === "agent" ? "agent" : "user";
          const timestamp = normalizeTimestampMs(item.timestamp);
          const turnId = item.turnId ?? item.id;
          return {
            id: turnId ?? buildMessageId(speaker, item.turnSequence, timestamp),
            turnId,
            speaker,
            text: sanitizeTranscriptText(item.text),
            turnSequence: item.turnSequence,
            timestamp,
            audioUrl: resolveAudioUrlFn(item.audioUrl),
            voiceId: item.voiceId,
          };
        })
        .sort(
          (a, b) =>
            a.turnSequence - b.turnSequence ||
            (a.speaker === b.speaker
              ? 0
              : a.speaker === "user"
                ? -1
                : 1) ||
            a.timestamp - b.timestamp ||
            a.id.localeCompare(b.id),
        ),
    [resolveAudioUrlFn],
  );

  const fetchLatestSnapshotMessages = useCallback(async () => {
    if (!sessionDescriptor?.sessionId || typeof window === "undefined") {
      return null;
    }

    try {
      const serviceUrl = publicEnv("NEXT_PUBLIC_SERVICE_URL")?.trim();
      const backendUrl = publicEnv("NEXT_PUBLIC_BACKEND_URL")?.trim();
      const base =
        (serviceUrl && serviceUrl.length ? serviceUrl : null) ??
        (backendUrl && backendUrl.length ? backendUrl : null) ??
        window.location.origin;
      const snapshotUrl = new URL(
        `/voice/v1/work-simulations/interaction-scenes/sessions/${sessionDescriptor.sessionId}/snapshot`,
        base,
      );
      const authSession = await getSession().catch(() => null);
      const jwt = authSession?.jwt;
      const response = await fetch(snapshotUrl.toString(), {
        method: "GET",
        headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error(`Snapshot fetch failed (${response.status})`);
      }
      const payload = (await response.json()) as {
        history?: SnapshotHistoryMessage[];
      };
      if (!Array.isArray(payload.history)) {
        return null;
      }
      return mapHistoryMessages(payload.history);
    } catch {
      return null;
    }
  }, [mapHistoryMessages, sessionDescriptor?.sessionId]);

  const handleComplete = useCallback(
    async (event: SessionCompleteEvent) => {
      const endedAt = Date.now();
      const durationSec = Math.max(
        0,
        Math.round((endedAt - startedAtRef.current) / 1000),
      );
      const objectivesSnapshot = Object.fromEntries(
        Object.entries(objectiveState).map(([key, value]) => [
          key,
          { ...value },
        ]),
      );
      const latestSnapshotMessages = await fetchLatestSnapshotMessages();
      const transcriptForCompletion =
        latestSnapshotMessages && latestSnapshotMessages.length
          ? mergeConversationMessages(uiState.messages, latestSnapshotMessages)
          : uiState.messages;

      if (onComplete) {
        await onComplete({
          summary: event.summary,
          completionReason: event.completionReason,
          score: event.score,
          rubric: event.rubric,
          turnsTaken: turnsRef.current,
          durationSec,
          transcript: transcriptForCompletion,
          objectives: objectivesSnapshot,
        });
      }
    },
    [fetchLatestSnapshotMessages, objectiveState, onComplete, uiState.messages],
  );

  const confettiAnchorId = useMemo(
    () => `interaction-confetti-${sceneId}`,
    [sceneId],
  );
  const { reward: triggerObjectiveConfetti } = useReward(
    confettiAnchorId,
    "confetti",
    {
      angle: 90,
      spread: 120,
      startVelocity: 25,
      decay: 0.92,
      elementCount: 200,
    },
  );
  const celebratedObjectivesRef = useRef<Set<string>>(new Set());

  const updateObjective = useCallback(
    (objectiveId: string, status: ObjectiveState["status"]) => {
      setObjectiveState((prev) => {
        if (!prev[objectiveId]) {
          return prev;
        }
        return {
          ...prev,
          [objectiveId]: {
            ...prev[objectiveId],
            status,
          },
        };
      });
    },
    [],
  );

  const handleStreamEvent = useCallback(
    (event: InteractionStreamEvent) => {
      switch (event.type) {
        case "session_started": {
          if ("session" in event && event.session) {
            setSessionDescriptor(event.session as InteractionSessionDescriptor);
            startedAtRef.current = parseStartedAtMs(event.session.startedAt);
            setSessionStarted(true);
          }
          return;
        }
        case "user_transcript": {
          const baseTimestamp =
            userTurnTimestampRef.current[event.turnSequence] ??
            normalizeTimestampMs(event.timestamp);
          userTurnTimestampRef.current[event.turnSequence] = baseTimestamp;
          turnsRef.current = Math.max(turnsRef.current, event.turnSequence);
          setTurns(turnsRef.current);
          setSessionStarted(true);
          setPendingHintTurnSequence(event.turnSequence);
          dispatchUI({
            type: "user_transcript",
            message: {
              id:
                event.turnId ??
                buildMessageId("user", event.turnSequence, baseTimestamp),
              turnId: event.turnId,
              speaker: "user",
              text: sanitizeTranscriptText(event.text),
              turnSequence: event.turnSequence,
              timestamp: baseTimestamp,
            },
          });
          if (event.objectiveId) {
            updateObjective(event.objectiveId, "in_progress");
          }
          return;
        }
        case "agent_response": {
          const timestamp = normalizeTimestampMs(event.timestamp);
          setSessionStarted(true);
          dispatchUI({
            type: "agent_response",
            message: {
              id:
                event.turnId ??
                buildMessageId("agent", event.turnSequence, timestamp),
              turnId: event.turnId,
              speaker: "agent",
              text: sanitizeTranscriptText(event.text),
              turnSequence: event.turnSequence,
              timestamp,
              audioUrl: resolveAudioUrlFn(event.audioUrl),
              voiceId: event.voiceId,
            },
          });
          return;
        }
        case "agent_state": {
          activeAgentTurnSequenceRef.current = Math.max(0, event.turnSequence ?? 0);
          if (
            event.state === "thinking" ||
            event.state === "speaking" ||
            event.state === "listening"
          ) {
            streamingAgentTurnSequenceRef.current = Math.max(
              0,
              event.turnSequence ?? 0,
            );
          }
          setAgentState(event.state);
          dispatchUI({
            type: "agent_state",
            state: event.state,
            turnSequence: event.turnSequence,
          });
          return;
        }
        case "user_state": {
          setUserSpeaking(event.state === "speaking");
          return;
        }
        case "checkpoint_update": {
          if (
            event.status === "completed" &&
            event.objectiveId &&
            !celebratedObjectivesRef.current.has(event.objectiveId)
          ) {
            celebratedObjectivesRef.current.add(event.objectiveId);
            triggerObjectiveConfetti();
          }
          updateObjective(event.objectiveId, event.status);
          return;
        }
        case "hint": {
          dispatchUI({ type: "hint", hint: event });
          setPendingHintTurnSequence((current) =>
            current !== null && event.turnSequence >= current ? null : current,
          );
          return;
        }
        case "budget_warning": {
          setBudgetWarning(event);
          return;
        }
        case "session_complete": {
          setEndingSession(false);
          dispatchUI({ type: "session_complete" });
          void handleComplete(event);
          return;
        }
        case "session_cancelled": {
          setEndingSession(false);
          setErrorMessage(event.reason);
          suppressDisconnectRef.current = true;
          disconnectRef.current();
          onCancel();
          return;
        }
        default:
          return;
      }
    },
    [
      handleComplete,
      onCancel,
      resolveAudioUrlFn,
      triggerObjectiveConfetti,
      updateObjective,
    ],
  );

  const handleServerMessage = useCallback(
    (payload: InteractionWsServerMessage) => {
      switch (payload.type) {
        case "session.ready": {
          const historyMessages = mapHistoryMessages(payload.history);
          historyMessages.forEach((entry) => {
            if (entry.speaker === "user") {
              userTurnTimestampRef.current[entry.turnSequence] = entry.timestamp;
            }
          });
          suppressDisconnectRef.current = false;
          setSessionDescriptor(payload.session);
          setConnectionCount(payload.connectionCount);
          setWsState("ready");
          setErrorMessage(null);
          startedAtRef.current = parseStartedAtMs(payload.session.startedAt);
          turnsRef.current = payload.turnsTaken;
          activeAgentTurnSequenceRef.current =
            historyMessages
              .filter((message) => message.speaker === "agent")
              .reduce(
                (maxSequence, message) =>
                  Math.max(maxSequence, message.turnSequence),
                0,
              ) ?? 0;
          streamingAgentTurnSequenceRef.current =
            activeAgentTurnSequenceRef.current;
          setTurns(payload.turnsTaken);
          setBudgetWarning(null);
          setPendingHintTurnSequence(null);
          setEndingSession(false);
          setSessionStarted(historyMessages.length > 0);
          setAgentState("idle");
          setUserSpeaking(false);
          dispatchUI({
            type: "session.ready",
            messages: historyMessages,
            isNew: Boolean(payload.isNew),
          });
          setObjectiveState(() => {
            const next: Record<string, ObjectiveState> = {};
            for (const objective of objectives) {
              const key = objective.id ?? objective.label;
              next[key] = {
                label: objective.label,
                status: payload.objectiveState[key] ?? "pending",
              };
            }
            return next;
          });
          if (payload.currentHint) {
            dispatchUI({ type: "hint", hint: payload.currentHint });
          }
          void unlockInteractionAudio();

          const alreadyCuedForSession =
            resumeCueSessionIdRef.current === payload.session.sessionId;
          if (!alreadyCuedForSession && historyMessages.length > 0) {
            const lastAgentMessage = [...historyMessages]
              .reverse()
              .find((message) => message.speaker === "agent");
            if (lastAgentMessage) {
              resumeCueSessionIdRef.current = payload.session.sessionId;
              setFocusedMessageId(lastAgentMessage.id);
              window.setTimeout(() => {
                setFocusedMessageId((current) =>
                  current === lastAgentMessage.id ? null : current,
                );
              }, 2200);

              if (lastAgentMessage.audioUrl) {
                try {
                  if (resumeCueAudioRef.current) {
                    resumeCueAudioRef.current.pause();
                    resumeCueAudioRef.current = null;
                  }
                  const preview = new Audio(lastAgentMessage.audioUrl);
                  preview.preload = "auto";
                  resumeCueAudioRef.current = preview;
                  void preview.play().catch(() => {
                  });
                } catch {
                }
              }
            }
          }
          return;
        }
        case "ack": {
          if (payload.action === "session.end") {
            setEndingSession(true);
          }
          return;
        }
        case "presence": {
          setConnectionCount(payload.connectionCount);
          return;
        }
        case "event": {
          handleStreamEvent(payload.event);
          return;
        }
        case "error": {
          setErrorMessage(payload.message);
          if (payload.code === "unauthorized" || payload.code === "forbidden") {
            suppressDisconnectRef.current = true;
            disconnectRef.current();
            onCancel();
            setWsState("error");
          }
          return;
        }
        case "pong":
        default:
          return;
      }
    },
    [handleStreamEvent, mapHistoryMessages, objectives, onCancel],
  );
  handleServerMessageRef.current = handleServerMessage;

  const handleConnectionLost = useCallback(() => {
    setEndingSession(false);
    setUserSpeaking(false);
    dispatchUI({ type: "connection_lost" });
  }, []);

  useInteractionConnection({
    sceneId,
    handleServerMessageRef,
    setWsState,
    setErrorMessage,
    socketRef,
    safeSendRef,
    onConnectionLost: handleConnectionLost,
    suppressDisconnectRef,
  });

  const handleLiveKitTransportConnected = useCallback(() => {
    setLivekitTransportConnected(true);
  }, []);

  const handleLiveKitTransportDisconnected = useCallback(() => {
    setLivekitTransportConnected(false);
    if (!suppressDisconnectRef.current) {
      dispatchUI({ type: "connection_lost" });
    }
  }, []);

  const handleAgentTranscription = useCallback(
    ({
      text,
      isFinal,
      timestamp,
    }: {
      participantIdentity: string | null;
      text: string;
      isFinal: boolean;
      timestamp: number;
    }) => {
      const sanitized = sanitizeTranscriptText(text);
      if (!sanitized.length) {
        return;
      }
      const turnSequence = Math.max(
        0,
        streamingAgentTurnSequenceRef.current ??
          activeAgentTurnSequenceRef.current,
      );
      const normalizedTimestamp = normalizeTimestampMs(timestamp);
      setSessionStarted(true);
      dispatchUI({
        type: "agent_response",
        message: {
          id: buildMessageId("agent", turnSequence, normalizedTimestamp),
          speaker: "agent",
          text: sanitized,
          turnSequence,
          timestamp: normalizedTimestamp,
          isLive: !isFinal,
        },
      });
    },
    [],
  );

  const {
    connected: livekitRoomConnected,
    connecting: livekitRoomConnecting,
    setMicrophoneMuted: setLiveKitMicrophoneMuted,
    disconnectLiveKit,
  } = useInteractionLiveKitRoom({
    sceneId,
    wsState,
    sessionDescriptor,
    initiallyMuted: isMuted || micPermissionStatus !== "granted",
    greetingLocked: uiState.greetingLocked,
    setErrorMessage,
    onTransportConnected: handleLiveKitTransportConnected,
    onTransportDisconnected: handleLiveKitTransportDisconnected,
    onAgentTranscription: handleAgentTranscription,
  });

  useEffect(() => {
    setLivekitTransportConnected(livekitRoomConnected);
  }, [livekitRoomConnected]);

  const disconnect = useCallback(() => {
    const socket = socketRef.current;
    if (socket) {
      try {
        socket.close();
      } catch {
        // noop
      }
      socketRef.current = null;
    }
    void disconnectLiveKit();
  }, [disconnectLiveKit]);
  disconnectRef.current = disconnect;

  useEffect(() => {
    return () => {
      suppressDisconnectRef.current = true;
      if (resumeCueAudioRef.current) {
        try {
          resumeCueAudioRef.current.pause();
        } catch {
          // noop
        }
        resumeCueAudioRef.current = null;
      }
      disconnect();
    };
  }, [disconnect]);

  const confirmLeave = useCallback(() => {
    if (typeof window === "undefined") {
      return true;
    }
    if (allowNavigationRef.current) {
      return true;
    }
    return window.confirm(EXIT_CONFIRM_MESSAGE);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (allowNavigationRef.current) {
        return;
      }
      event.preventDefault();
      event.returnValue = EXIT_CONFIRM_MESSAGE;
    };

    const handlePopState = () => {
      if (allowNavigationRef.current || handlingPopRef.current) {
        return;
      }
      handlingPopRef.current = true;
      const confirmed = window.confirm(EXIT_CONFIRM_MESSAGE);
      if (confirmed) {
        allowNavigationRef.current = true;
        suppressDisconnectRef.current = true;
        disconnect();
        window.history.back();
      } else {
        window.history.pushState(
          { interactionCallGuard: true },
          "",
          window.location.href,
        );
      }
      window.setTimeout(() => {
        handlingPopRef.current = false;
      }, 0);
    };

    const currentState = window.history.state as
      | { interactionCallGuard?: boolean }
      | null;
    if (!currentState?.interactionCallGuard) {
      window.history.pushState(
        { interactionCallGuard: true },
        "",
        window.location.href,
      );
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [disconnect]);

  useEffect(() => {
    const completed = Object.entries(objectiveState)
      .filter(([, value]) => value.status === "completed")
      .map(([key]) => key);
    celebratedObjectivesRef.current = new Set(completed);
  }, [objectiveState]);

  const safeSend = useCallback((message: InteractionWsClientMessage) => {
    safeSendRef.current(message);
  }, []);

  const handleToggleMute = useCallback(async () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (livekitTransportConnected) {
      try {
        await setLiveKitMicrophoneMuted(nextMuted);
      } catch {
        setErrorMessage("We couldn't toggle mute. Try again.");
      }
    }
  }, [isMuted, livekitTransportConnected, setLiveKitMicrophoneMuted]);

  const endSessionManually = useCallback(() => {
    if (!confirmLeave()) {
      return;
    }
    setEndingSession(true);
    allowNavigationRef.current = true;
    if (wsState !== "ready") {
      suppressDisconnectRef.current = true;
      disconnect();
      onCancel();
      return;
    }
    safeSend({
      type: "session.end",
      reason: "user_requested",
    });
  }, [confirmLeave, disconnect, onCancel, safeSend, wsState]);

  const connectionStatus = useMemo(() => {
    if (uiState.connectionLost || wsState === "error") {
      return {
        label: "Disconnected",
        tone: "border border-rose-200 bg-rose-50 text-rose-700",
        dot: "bg-rose-500",
      } as const;
    }
    if (livekitTransportConnected) {
      return {
        label: "Live",
        tone: "border border-emerald-200 bg-emerald-50 text-emerald-700",
        dot: "bg-emerald-500",
      } as const;
    }
    if (wsState === "ready") {
      return {
        label: "Connected",
        tone: "border border-blue-200 bg-blue-50 text-blue-700",
        dot: "bg-blue-500",
      } as const;
    }
    return {
      label: "Connecting…",
      tone: "border border-amber-200 bg-amber-50 text-amber-700",
      dot: "bg-amber-500",
    } as const;
  }, [livekitTransportConnected, uiState.connectionLost, wsState]);

  const presenceLabel = useMemo(() => {
    const count = Math.max(1, connectionCount);
    const noun = count === 1 ? "participant" : "participants";
    return `${count} ${noun}`;
  }, [connectionCount]);

  const awaitingAgent =
    uiState.greetingLocked &&
    uiState.messages.length === 0 &&
    agentState !== "speaking";

  const hintGenerating = useMemo(
    () =>
      pendingHintTurnSequence !== null &&
      (uiState.hint?.turnSequence ?? Number.NEGATIVE_INFINITY) <
        pendingHintTurnSequence,
    [pendingHintTurnSequence, uiState.hint],
  );

  const microphoneState: RecorderState = useMemo(() => {
    if (uiState.connectionLost || wsState === "error") {
      return "error";
    }
    if (livekitRoomConnecting || wsState !== "ready") {
      return "initializing";
    }
    if (agentState === "thinking") {
      return "processing";
    }
    if (
      isMuted ||
      micPermissionStatus !== "granted" ||
      uiState.greetingLocked ||
      !livekitTransportConnected
    ) {
      return "idle";
    }
    return userSpeaking ? "speaking" : "listening";
  }, [
    agentState,
    isMuted,
    livekitRoomConnecting,
    livekitTransportConnected,
    micPermissionStatus,
    uiState.connectionLost,
    uiState.greetingLocked,
    userSpeaking,
    wsState,
  ]);

  const micStatusLabel = useMemo(() => {
    if (uiState.connectionLost) {
      return "connection-lost";
    }
    if (endingSession) {
      return "Ending call…";
    }
    if (livekitRoomConnecting || wsState !== "ready") {
      return "Connecting voice…";
    }
    if (uiState.greetingLocked && !uiState.greetingStarted) {
      return "Preparing greeting…";
    }
    if (uiState.greetingLocked) {
      return "Greeting in progress…";
    }
    if (agentState === "thinking") {
      return "Processing response…";
    }
    if (userSpeaking) {
      return "Listening to you…";
    }
    if (micPermissionStatus !== "granted") {
      return "Microphone disabled";
    }
    if (isMuted) {
      return "Muted";
    }
    return livekitTransportConnected ? "Listening" : "Idle";
  }, [
    agentState,
    isMuted,
    livekitRoomConnecting,
    livekitTransportConnected,
    micPermissionStatus,
    userSpeaking,
    uiState.connectionLost,
    endingSession,
    uiState.greetingLocked,
    uiState.greetingStarted,
    wsState,
  ]);

  return (
    <section
      className="relative flex h-full min-h-0 w-full flex-col gap-2 overflow-hidden bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.10),_transparent_28%),linear-gradient(180deg,_rgba(248,250,252,0.98),_rgba(255,255,255,0.96))] px-2 py-1.5 sm:px-4 sm:py-2"
    >
      <span id={confettiAnchorId} className="sr-only" aria-hidden="true" />
      <HeaderBar
        title={title}
        personaName={persona.name}
        connectionStatus={connectionStatus}
        presenceLabel={presenceLabel}
        callDuration={callDuration}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onCancel={endSessionManually}
        endingSession={endingSession}
        errorMessage={errorMessage}
      />

      {uiState.connectionLost ? (
        <Alert variant="error" margin="0">
          We lost the connection. Reconnecting…
        </Alert>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden lg:flex-row">
        <ObjectivesPanel
          objectives={objectives}
          objectiveState={objectiveState}
          budgetWarning={budgetWarning}
          hint={uiState.hint}
        />

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
        <TranscriptList
          personaName={persona.name}
          messages={uiState.messages}
          awaitingAgent={awaitingAgent}
          agentReplying={agentState === "thinking"}
          title={title}
          hint={uiState.hint}
          hintGenerating={hintGenerating}
          scrollViewportRef={scrollViewportRef}
          focusedMessageId={focusedMessageId}
        />

          {!uiState.connectionLost && errorMessage ? (
            <ErrorBanner errorMessage={errorMessage} />
          ) : null}
        </div>
      </div>

      <ControlBar
        micStatusLabel={micStatusLabel}
        microphoneState={microphoneState}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        showTurnCap={showTurnCap}
        limits={limits}
        remainingTurns={remainingTurns ?? 0}
      />

      {showPermissionOverlay ? (
        <PermissionOverlay
          personaName={persona.name}
          micPermissionStatus={micPermissionStatus}
          micPermissionLoading={micPermissionLoading}
          permissionButtonLabel={permissionButtonLabel}
          requestMicrophoneAccess={requestMicrophoneAccess}
        />
      ) : null}
    </section>
  );
}
