import { useCallback, useEffect, useRef, useState } from "react";
import { ParticipantKind, Room, RoomEvent, Track } from "livekit-client";

import { publicEnv } from "@/lib/env/public";
import { getSession } from "@/lib/auth/client";
import type { InteractionSessionDescriptor } from "@/types/interactions";
import { routeRemoteAudioTrack } from "../livekit-audio-routing";
import {
  normalizeTimestampMs,
  setRuntimeVoiceServiceBase,
  upsertLiveKitTranscriptionSegment,
} from "../utils";

type LiveKitConnectResponse = {
  session: {
    sessionId: string;
    sceneId: string;
    status: string;
    limits: { maxTurns: number; maxDurationSec: number };
    startedAt: string;
    transport?: string;
  };
  livekit: {
    url: string;
    roomName: string;
    token: string;
    participantIdentity: string;
  };
  ws: {
    url: string;
  };
};

type RoomLike = {
  connect: (url: string, token: string) => Promise<void>;
  disconnect: () => Promise<void>;
  startAudio?: () => Promise<void>;
  canPlaybackAudio?: boolean;
  registerTextStreamHandler?: (
    topic: string,
    callback: (
      reader: {
        info: {
          id?: string;
          timestamp?: number;
          attributes?: Record<string, unknown>;
        };
        readAll: () => Promise<string>;
      },
      participantInfo: { identity: string },
    ) => void,
  ) => void;
  unregisterTextStreamHandler?: (topic: string) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on: (event: unknown, handler: (...args: any[]) => void) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  off: (event: unknown, handler: (...args: any[]) => void) => void;
  localParticipant: {
    setMicrophoneEnabled: (enabled: boolean) => Promise<unknown>;
  };
};

type TrackNamespace = {
  Kind?: {
    Audio?: unknown;
  };
};

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string,
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}

const LIVEKIT_TRANSCRIPTION_RESET_GAP_MS = 2500;
const LIVEKIT_TRANSCRIPTION_MAX_SEGMENTS = 24;

interface UseInteractionLiveKitRoomParams {
  sceneId: string;
  wsState: "connecting" | "ready" | "closed" | "error";
  sessionDescriptor: InteractionSessionDescriptor | null;
  initiallyMuted: boolean;
  greetingLocked: boolean;
  setErrorMessage: (message: string | null) => void;
  onTransportConnected: () => void;
  onTransportDisconnected: () => void;
  onAgentSpeakingChange?: (speaking: boolean) => void;
  onAgentTranscription?: (payload: {
    participantIdentity: string | null;
    text: string;
    isFinal: boolean;
    timestamp: number;
  }) => void;
}

export function useInteractionLiveKitRoom({
  sceneId,
  wsState,
  sessionDescriptor,
  initiallyMuted,
  greetingLocked,
  setErrorMessage,
  onTransportConnected,
  onTransportDisconnected,
  onAgentSpeakingChange,
  onAgentTranscription,
}: UseInteractionLiveKitRoomParams) {
  const roomRef = useRef<RoomLike | null>(null);
  const connectKeyRef = useRef<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const connectedRef = useRef(false);
  const connectingRef = useRef(false);
  const greetingLockedRef = useRef(greetingLocked);
  const initiallyMutedRef = useRef(initiallyMuted);

  const audioElementsRef = useRef<Map<string, HTMLMediaElement>>(new Map());
  const transcriptionSegmentsRef = useRef<
    Map<
      string,
      Map<
        string,
        {
          id: string;
          text: string;
          final: boolean;
          timestamp: number;
        }
      >
    >
  >(new Map());
  const remoteAgentIdentityRef = useRef<string | null>(null);

  // These refs allow the long-running connect() closure to read the latest
  // values without the values appearing in the effect's dependency array
  // (which would tear down the LiveKit connection on every change).
  const sessionDescriptorRef = useRef(sessionDescriptor);
  useEffect(() => {
    sessionDescriptorRef.current = sessionDescriptor;
  }, [sessionDescriptor]);

  const onTransportConnectedRef = useRef(onTransportConnected);
  useEffect(() => {
    onTransportConnectedRef.current = onTransportConnected;
  }, [onTransportConnected]);

  const onTransportDisconnectedRef = useRef(onTransportDisconnected);
  useEffect(() => {
    onTransportDisconnectedRef.current = onTransportDisconnected;
  }, [onTransportDisconnected]);

  const onAgentSpeakingChangeRef = useRef(onAgentSpeakingChange);
  useEffect(() => {
    onAgentSpeakingChangeRef.current = onAgentSpeakingChange;
  }, [onAgentSpeakingChange]);

  const onAgentTranscriptionRef = useRef(onAgentTranscription);
  useEffect(() => {
    onAgentTranscriptionRef.current = onAgentTranscription;
  }, [onAgentTranscription]);

  useEffect(() => {
    connectedRef.current = connected;
  }, [connected]);

  useEffect(() => {
    connectingRef.current = connecting;
  }, [connecting]);

  useEffect(() => {
    greetingLockedRef.current = greetingLocked;
  }, [greetingLocked]);

  useEffect(() => {
    initiallyMutedRef.current = initiallyMuted;
  }, [initiallyMuted]);

  const disconnectLiveKit = useCallback(async () => {
    connectKeyRef.current = null;
    const room = roomRef.current;
    roomRef.current = null;

    for (const element of audioElementsRef.current.values()) {
      try {
        element.pause();
      } catch {
        // noop
      }
      try {
        element.remove();
      } catch {
        // noop
      }
    }
    audioElementsRef.current.clear();
    transcriptionSegmentsRef.current.clear();
    remoteAgentIdentityRef.current = null;
    onAgentSpeakingChangeRef.current?.(false);

    if (room) {
      try {
        room.unregisterTextStreamHandler?.("lk.transcription");
      } catch {
        // noop
      }
      try {
        await room.disconnect();
      } catch {
        // noop
      }
    }
    setConnected(false);
    connectedRef.current = false;
    setConnecting(false);
    connectingRef.current = false;
    onTransportDisconnectedRef.current();
  }, []);

  const setMicrophoneMuted = useCallback(async (muted: boolean) => {
    const room = roomRef.current;
    if (!room) {
      return;
    }
    await room.localParticipant.setMicrophoneEnabled(
      !muted && !greetingLockedRef.current,
    );
  }, []);

  // Derive primitive values for the dependency array so the effect only
  // re-runs when the session *identity* changes, not when the object ref does.
  const sessionId = sessionDescriptor?.sessionId ?? null;
  const sessionTransport = sessionDescriptor?.transport ?? null;

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    if (wsState !== "ready") {
      return;
    }
    if (!sessionId) {
      return;
    }
    if (sessionTransport !== "livekit_room") {
      return;
    }
    if (connectedRef.current || connectingRef.current) {
      return;
    }

    const connectKey = `${sceneId}:${sessionId}`;
    if (
      connectKeyRef.current === connectKey &&
      (connectedRef.current || connectingRef.current)
    ) {
      return;
    }

    let cancelled = false;
    connectKeyRef.current = connectKey;
    setConnecting(true);
    connectingRef.current = true;

    const cleanupDetachedElement = (trackKey: string) => {
      const element = audioElementsRef.current.get(trackKey);
      if (!element) return;
      audioElementsRef.current.delete(trackKey);
      try {
        element.pause();
      } catch {
        // noop
      }
      try {
        element.remove();
      } catch {
        // noop
      }
    };

    let removeManualAudioStartListeners: (() => void) | null = null;

    const clearParticipantTranscriptions = (
      participantIdentity?: string | null,
      publication?: { trackSid?: string; sid?: string } | null,
    ) => {
      if (!participantIdentity) {
        return;
      }
      const trackKey = publication?.trackSid ?? publication?.sid;
      if (trackKey) {
        transcriptionSegmentsRef.current.delete(
          `${participantIdentity}:${trackKey}`,
        );
        return;
      }
      for (const key of [...transcriptionSegmentsRef.current.keys()]) {
        if (key.startsWith(`${participantIdentity}:`)) {
          transcriptionSegmentsRef.current.delete(key);
        }
      }
    };

    const clearManualAudioStartListeners = () => {
      if (!removeManualAudioStartListeners) {
        return;
      }
      removeManualAudioStartListeners();
      removeManualAudioStartListeners = null;
    };

    const installManualAudioStartListeners = (room: RoomLike) => {
      if (typeof window === "undefined") {
        return;
      }
      if (typeof room.startAudio !== "function") {
        return;
      }
      if (removeManualAudioStartListeners) {
        return;
      }

      const handleUserGesture = () => {
        void room
          .startAudio?.()
          .then(() => {
            clearManualAudioStartListeners();
          })
          .catch(() => {
          });
      };

      window.addEventListener("click", handleUserGesture, true);
      window.addEventListener("touchend", handleUserGesture, true);
      window.addEventListener("keydown", handleUserGesture, true);
      removeManualAudioStartListeners = () => {
        window.removeEventListener("click", handleUserGesture, true);
        window.removeEventListener("touchend", handleUserGesture, true);
        window.removeEventListener("keydown", handleUserGesture, true);
      };
    };

    const connect = async () => {
      const serviceUrl = publicEnv("NEXT_PUBLIC_SERVICE_URL")?.trim();
      const backendUrl = publicEnv("NEXT_PUBLIC_BACKEND_URL")?.trim();
      const base =
        (serviceUrl && serviceUrl.length ? serviceUrl : null) ??
        (backendUrl && backendUrl.length ? backendUrl : null) ??
        window.location.origin;
      setRuntimeVoiceServiceBase(base);
      const connectUrl = new URL(
        `/voice/v1/work-simulations/interaction-scenes/sessions/${sceneId}/connect`,
        base,
      );
      const authSession = await getSession();
      const jwt = authSession?.jwt;
      const response = await fetch(connectUrl.toString(), {
        method: "POST",
        headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
        credentials: "include",
      });
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || `LiveKit connect failed (${response.status})`);
      }
      const payload = (await response.json()) as LiveKitConnectResponse;
      setRuntimeVoiceServiceBase(payload?.ws?.url ?? base);
      if (!payload?.livekit?.url || !payload?.livekit?.token) {
        throw new Error(
          "Voice service returned an invalid LiveKit connect payload.",
        );
      }
      if (payload.livekit.token.startsWith("dev-livekit-token::")) {
        throw new Error(
          "Voice service is not minting real LiveKit tokens. Configure LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET on /service.",
        );
      }

      if (cancelled) {
        return;
      }

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
      }) as unknown as RoomLike;

      roomRef.current = room;

      const roomEvent = RoomEvent as unknown as Record<string, string>;

      const handleTrackSubscribed = (
        track: {
          kind?: unknown;
          attach?: () => HTMLMediaElement;
        },
        publication: { trackSid?: string; sid?: string },
        participant: {
          identity?: string;
          kind?: unknown;
          isAgent?: boolean;
        },
      ) => {
        const trackKindAudio = (Track as unknown as TrackNamespace).Kind?.Audio;
        if (typeof track.attach !== "function") {
          return;
        }
        if (trackKindAudio !== undefined && track.kind !== trackKindAudio) {
          return;
        }
        const participantIdentity = participant.identity ?? null;
        const isAgentParticipant =
          participant.isAgent === true ||
          participant.kind === ParticipantKind.AGENT;
        if (!isAgentParticipant) {
          const routingDecision = routeRemoteAudioTrack({
            participantIdentity,
            participantKind: participant.kind,
            participantIsAgent: false,
            localParticipantIdentity: payload.livekit.participantIdentity,
            lockedRemoteIdentity: remoteAgentIdentityRef.current,
          });
          if (!routingDecision.accept) {
            return;
          }
          if (
            routingDecision.nextLockedIdentity &&
            routingDecision.nextLockedIdentity !== remoteAgentIdentityRef.current
          ) {
            remoteAgentIdentityRef.current = routingDecision.nextLockedIdentity;
          }
        } else {
        }

        const trackKey = String(
          publication.trackSid ??
            publication.sid ??
            `${participant.identity ?? "remote"}:audio`,
        );
        cleanupDetachedElement(trackKey);

        const element = track.attach();
        element.autoplay = true;
        element.muted = false;
        element.setAttribute("playsinline", "true");
        element.dataset.livekitInteractionAudio = "1";
        element.style.display = "none";
        document.body.appendChild(element);
        audioElementsRef.current.set(trackKey, element);
        void element.play().catch(() => {
        });
      };

      const handleTrackUnsubscribed = (
        _track: unknown,
        publication: { trackSid?: string; sid?: string },
        participant?: { identity?: string },
      ) => {
        const trackKey = String(publication.trackSid ?? publication.sid ?? "");
        if (!trackKey) return;
        cleanupDetachedElement(trackKey);
        clearParticipantTranscriptions(participant?.identity, publication);

        // If the locked agent's track was unsubscribed, unlock so the next
        // agent participant's audio can be accepted.
        if (
          participant?.identity &&
          participant.identity === remoteAgentIdentityRef.current
        ) {
          const hasRemainingTracks =
            [...audioElementsRef.current.keys()].length > 0;
          if (!hasRemainingTracks) {
            remoteAgentIdentityRef.current = null;
          }
        }
      };

      const handleParticipantDisconnected = (participant: {
        identity?: string;
      }) => {
        clearParticipantTranscriptions(participant.identity);
        if (
          participant.identity &&
          participant.identity === remoteAgentIdentityRef.current
        ) {
          remoteAgentIdentityRef.current = null;
        }
      };

      const handleActiveSpeakersChanged = (
        speakers: Array<{ identity?: string }> | undefined,
      ) => {
        if (!speakers?.length) {
          transcriptionSegmentsRef.current.clear();
          onAgentSpeakingChangeRef.current?.(false);
          return;
        }
        const speaking = speakers.some(
          (speaker) =>
            speaker.identity &&
            speaker.identity !== payload.livekit.participantIdentity,
        );
        if (!speaking) {
          transcriptionSegmentsRef.current.clear();
        }
        onAgentSpeakingChangeRef.current?.(speaking);
      };

      const handleTextStreamTranscription = (
        reader: {
          info: {
            id?: string;
            timestamp?: number;
            attributes?: Record<string, unknown>;
          };
          readAll: () => Promise<string>;
        },
        participantInfo: { identity: string },
      ) => {
        void (async () => {
          const participantIdentity = participantInfo.identity ?? null;
          if (
            !participantIdentity ||
            participantIdentity === payload.livekit.participantIdentity
          ) {
            return;
          }

          const attributes = reader.info.attributes ?? {};
          const segmentId =
            typeof attributes["lk.segment_id"] === "string"
              ? attributes["lk.segment_id"]
              : reader.info.id;
          if (!segmentId) {
            return;
          }
          const trackId =
            typeof attributes["lk.transcribed_track_id"] === "string"
              ? attributes["lk.transcribed_track_id"]
              : "transcription";
          const streamText = (await reader.readAll()).trim();
          if (!streamText.length) {
            return;
          }

          const transcriptionKey = `${participantIdentity}:${trackId}`;
          const normalizedTimestamp = normalizeTimestampMs(reader.info.timestamp);
          let existingSegments =
            transcriptionSegmentsRef.current.get(transcriptionKey);
          if (existingSegments && !existingSegments.has(segmentId)) {
            let latestTimestamp = 0;
            for (const segment of existingSegments.values()) {
              latestTimestamp = Math.max(latestTimestamp, segment.timestamp);
            }
            const staleByGap =
              latestTimestamp > 0 &&
              normalizedTimestamp - latestTimestamp >
                LIVEKIT_TRANSCRIPTION_RESET_GAP_MS;
            const overSegmentBudget =
              existingSegments.size >= LIVEKIT_TRANSCRIPTION_MAX_SEGMENTS;
            if (staleByGap || overSegmentBudget) {
              existingSegments = undefined;
            }
          }
          const aggregated = upsertLiveKitTranscriptionSegment(existingSegments, {
            id: segmentId,
            text: streamText,
            final:
              attributes["lk.transcription_final"] === true ||
              attributes["lk.transcription_final"] === "true",
            timestamp: normalizedTimestamp,
          });
          if (!aggregated.text.length) {
            return;
          }

          onAgentTranscriptionRef.current?.({
            participantIdentity,
            text: aggregated.text,
            isFinal: aggregated.isFinal,
            timestamp: aggregated.timestamp,
          });

          if (aggregated.segments) {
            transcriptionSegmentsRef.current.set(
              transcriptionKey,
              aggregated.segments,
            );
          } else {
            transcriptionSegmentsRef.current.delete(transcriptionKey);
          }
        })().catch(() => {
        });
      };

      const handleDisconnected = () => {
        if (cancelled) return;
        clearManualAudioStartListeners();
        room.unregisterTextStreamHandler?.("lk.transcription");
        for (const key of [...audioElementsRef.current.keys()]) {
          cleanupDetachedElement(key);
        }
        transcriptionSegmentsRef.current.clear();
        roomRef.current = null;
        setConnected(false);
        connectedRef.current = false;
        setConnecting(false);
        connectingRef.current = false;
        onTransportDisconnectedRef.current();
      };

      const handleConnectionStateChanged = (_state: unknown) => {
      };

      const handleReconnecting = () => {
      };

      const handleReconnected = () => {
      };

      const handleAudioPlaybackStatusChanged = () => {
        if (room.canPlaybackAudio === false) {
          installManualAudioStartListeners(room);
          return;
        }
        clearManualAudioStartListeners();
      };

      room.on(roomEvent.TrackSubscribed, handleTrackSubscribed);
      room.on(roomEvent.TrackUnsubscribed, handleTrackUnsubscribed);
      room.on(roomEvent.ActiveSpeakersChanged, handleActiveSpeakersChanged);
      room.registerTextStreamHandler?.(
        "lk.transcription",
        handleTextStreamTranscription,
      );
      room.on(roomEvent.Disconnected, handleDisconnected);
      if (roomEvent.ParticipantDisconnected) {
        room.on(
          roomEvent.ParticipantDisconnected,
          handleParticipantDisconnected,
        );
      }
      if (roomEvent.ConnectionStateChanged) {
        room.on(roomEvent.ConnectionStateChanged, handleConnectionStateChanged);
      }
      if (roomEvent.Reconnecting) {
        room.on(roomEvent.Reconnecting, handleReconnecting);
      }
      if (roomEvent.Reconnected) {
        room.on(roomEvent.Reconnected, handleReconnected);
      }
      if (roomEvent.AudioPlaybackStatusChanged) {
        room.on(
          roomEvent.AudioPlaybackStatusChanged,
          handleAudioPlaybackStatusChanged,
        );
      }

      await withTimeout(
        room.connect(payload.livekit.url, payload.livekit.token),
        15_000,
        "Timed out connecting to LiveKit room. Check LIVEKIT_URL and network access to LiveKit Cloud.",
      );
      if (typeof room.startAudio === "function") {
        try {
          await room.startAudio();
        } catch {
        }
      }
      if (room.canPlaybackAudio === false) {
        installManualAudioStartListeners(room);
      }
      if (cancelled && roomRef.current !== room) {
        return;
      }
      await withTimeout(
        room.localParticipant.setMicrophoneEnabled(
          !initiallyMutedRef.current && !greetingLockedRef.current,
        ),
        15_000,
        !initiallyMutedRef.current && !greetingLockedRef.current
          ? "Timed out enabling microphone. Check browser mic permission and selected input device."
          : "Timed out configuring microphone.",
      );
      if (cancelled && roomRef.current !== room) {
        return;
      }

      setErrorMessage(null);
      setConnected(true);
      connectedRef.current = true;
      setConnecting(false);
      connectingRef.current = false;
      onTransportConnectedRef.current();
    };

    void connect().catch((error) => {
      if (cancelled) {
        return;
      }
      setConnecting(false);
      connectingRef.current = false;
      setConnected(false);
      connectedRef.current = false;
      onTransportDisconnectedRef.current();
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to connect realtime voice transport.",
      );
    });

    return () => {
      cancelled = true;
      clearManualAudioStartListeners();
      roomRef.current?.unregisterTextStreamHandler?.("lk.transcription");
    };
    // NOTE: Only primitive / state-setter deps belong here.  Callbacks
    // (onTransportConnected, onTransportDisconnected, onAgentSpeakingChange)
    // and the full sessionDescriptor object are consumed via stable refs so
    // that new object references don't tear down the LiveKit connection.
    // initiallyMuted / greetingLocked are likewise consumed via refs; the
    // separate mic-state effect below syncs them.
  }, [sceneId, sessionId, sessionTransport, setErrorMessage, wsState]);

  useEffect(() => {
    if (!connectedRef.current || !roomRef.current) {
      return;
    }
    void roomRef.current.localParticipant
      .setMicrophoneEnabled(
        !initiallyMutedRef.current && !greetingLockedRef.current,
      )
      .catch(() => {
      });
  }, [greetingLocked, initiallyMuted]);

  return {
    connected,
    connecting,
    setMicrophoneMuted,
    disconnectLiveKit,
  };
}
