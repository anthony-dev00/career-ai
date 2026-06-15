"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ClipboardPenLine,
  Check,
  Copy,
  Link2,
  Send,
  PhoneCall,
  Sparkles,
  Video,
  Waves,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
  Message,
  MessageContent,
} from "@/components/interview/elevenlabs-ui";
import { publicEnv } from "@/lib/env/public";
import type {
  InterviewClientMessage,
  InterviewServerMessage,
  InterviewSessionPayload,
  InterviewTranscriptMessage,
} from "@/types/interview";

type CallState = "idle" | "connecting" | "connected" | "ended";

const ELEVENLABS_AGENT_ID = publicEnv("NEXT_PUBLIC_ELEVENLABS_AGENT_ID");

export function InterviewCallPanel() {
  const [callState, setCallState] = useState<CallState>("idle");
  const [session, setSession] = useState<InterviewSessionPayload | null>(null);
  const [statusNote, setStatusNote] = useState(
    "Ready to start your AI interview",
  );
  const [latestAiLine, setLatestAiLine] = useState(
    "I'll lead the interview and score your responses in real time.",
  );
  const [latestUserLine, setLatestUserLine] = useState(
    "Waiting for your first answer.",
  );
  const [transcripts, setTranscripts] = useState<InterviewTranscriptMessage[]>(
    [],
  );
  const [connectionCount, setConnectionCount] = useState(0);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [cluster, setCluster] = useState("global");
  const [jobRole, setJobRole] = useState("Product Manager");
  const [firstName, setFirstName] = useState("Taylor");
  const [lastName, setLastName] = useState("Morgan");
  const [textMessage, setTextMessage] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const agentWsRef = useRef<WebSocket | null>(null);
  const userVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const wsUrl = (id: string) => {
    if (typeof window === "undefined") return "";
    const base = window.location.origin.replace(/^http/, "ws");
    return `${base}/api/interview/ws/${id}`;
  };

  useEffect(() => {
    return () => {
      wsRef.current?.close();
      agentWsRef.current?.close();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (callState !== "connected") return;

    let cancelled = false;
    const videoElement = userVideoRef.current;
    navigator.mediaDevices
      ?.getUserMedia?.({ video: true, audio: true })
      .then((stream) => {
        if (cancelled) return;
        streamRef.current = stream;
        if (videoElement) {
          videoElement.srcObject = stream;
          videoElement.muted = true;
          void videoElement.play().catch(() => null);
        }
        setMicActive(true);
      })
      .catch(() => {
        setMicActive(false);
      });

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoElement) {
        videoElement.srcObject = null;
      }
    };
  }, [callState]);

  useEffect(() => {
    const aiLine = [...transcripts].filter((t) => t.role === "ai").pop()?.text;
    const userLine = [...transcripts]
      .filter((t) => t.role === "user")
      .pop()?.text;
    if (aiLine) setLatestAiLine(aiLine);
    if (userLine) setLatestUserLine(userLine);
  }, [transcripts]);

  const orderedTranscripts = useMemo(
    () =>
      [...transcripts].sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      ),
    [transcripts],
  );

  const addTranscript = (incoming: InterviewTranscriptMessage) => {
    setTranscripts((prev) => {
      const exists = prev.find((item) => item.id === incoming.id);
      if (exists) return prev;
      return [...prev, incoming];
    });
  };

  const sendClientMessage = (message: InterviewClientMessage) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify(message));
  };

  const connectWebSocket = (id: string) => {
    const socket = new WebSocket(wsUrl(id));
    wsRef.current = socket;

    socket.onopen = () => {
      setCallState("connected");
      setStatusNote("Live interview in progress");
      sendClientMessage({
        type: "session.init",
        agentId: session?.agentId ?? ELEVENLABS_AGENT_ID,
      });
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as InterviewServerMessage;
        if (payload.type === "session.ready") {
          setSession(payload.session);
          setConnectionCount(payload.connectionCount);
          setTranscripts(payload.transcripts);
          setStatusNote("Ready — waiting for the first question");
        } else if (payload.type === "session.updated") {
          setSession(payload.session);
        } else if (payload.type === "transcript") {
          addTranscript(payload.transcript);
        } else if (payload.type === "status") {
          setStatusNote(payload.status);
        } else if (payload.type === "session.ended") {
          setCallState("ended");
          setStatusNote("Interview completed");
        }
      } catch {
      }
    };

    socket.onerror = () => {
      setError("Connection to ElevenLabs dropped. Retry the call.");
    };

    socket.onclose = () => {
      setMicActive(false);
      setCallState((prev) => (prev === "ended" ? prev : "idle"));
    };
  };

  const handleStart = async () => {
    if (isStarting || callState === "connected") return;
    setIsStarting(true);
    setError(null);
    setStatusNote("Creating a fresh interview session…");

    try {
      const response = await fetch("/api/interview/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: ELEVENLABS_AGENT_ID,
          cluster,
          job_role: jobRole,
          first_name: firstName,
          last_name: lastName,
        }),
      });

      if (!response.ok) {
        throw new Error("Unable to create interview session");
      }

      const payload = (await response.json()) as {
        session: InterviewSessionPayload;
      };

      setSession(payload.session);
      setCallState("connecting");
      setStatusNote("Connecting to ElevenLabs…");
      connectWebSocket(payload.session.id);
      connectElevenLabsAgent(payload.session.id);
    } catch {
      setError("Unable to start the interview. Please try again.");
      setCallState("idle");
    } finally {
      setIsStarting(false);
    }
  };

  const handleEnd = () => {
    sendClientMessage({ type: "end" });
    wsRef.current?.close();
    agentWsRef.current?.close();
    setCallState("ended");
    setStatusNote("Interview completed");
  };

  const handleTranscriptFromClient = (role: "ai" | "user", text: string) => {
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2);
    addTranscript({
      id,
      sessionId: session?.id ?? "local",
      role,
      text,
      createdAt: new Date().toISOString(),
    });
    sendClientMessage({ type: "transcript", role, text });
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1500);
      })
      .catch(() => {
        setCopiedId(null);
      });
  };

  const sendUserMessageToAgent = (text: string) => {
    if (!agentWsRef.current || agentWsRef.current.readyState !== WebSocket.OPEN)
      return;
    const payload = { type: "user_message", text };
    try {
      agentWsRef.current.send(JSON.stringify(payload));
    } catch {
    }
  };

  const handleSendText = () => {
    const trimmed = textMessage.trim();
    if (!trimmed) return;
    handleTranscriptFromClient("user", trimmed);
    sendUserMessageToAgent(trimmed);
    setTextMessage("");
  };

  const connectElevenLabsAgent = (sessionId: string) => {
    try {
      const serverHost = cluster.includes("eu")
        ? "api.eu.residency.elevenlabs.io"
        : cluster.includes("in")
          ? "api.in.residency.elevenlabs.io"
          : "api.elevenlabs.io";
      const url = `wss://${serverHost}/v1/convai/conversation?agent_id=${ELEVENLABS_AGENT_ID}`;
      const socket = new WebSocket(url);
      agentWsRef.current = socket;

      socket.onopen = () => {
        const initPayload = {
          type: "conversation_initiation_client_data",
          dynamic_variables: {
            cluster,
            job_role: jobRole,
            first_name: firstName,
            last_name: lastName,
          },
        };
        socket.send(JSON.stringify(initPayload));
      };

      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data as string) as unknown;
          if (!parsed || typeof parsed !== "object") {
            return;
          }
          const message = parsed as Record<string, unknown>;
          const type =
            typeof message.type === "string" ? message.type : undefined;

          if (type === "conversation_initiation_metadata") {
            const metadata = message.conversation_initiation_metadata_event;
            const conversationIdRaw =
              metadata &&
              typeof metadata === "object" &&
              !Array.isArray(metadata)
                ? (metadata as Record<string, unknown>).conversation_id
                : null;
            const conversationId =
              typeof conversationIdRaw === "string" ? conversationIdRaw : null;
            if (conversationId) {
              void fetch(`/api/interview/sessions/${sessionId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ conversationId }),
              }).catch(() => undefined);
              sendClientMessage({
                type: "session.init",
                agentId: ELEVENLABS_AGENT_ID,
                conversationId,
              });
            }
          }

          if (type === "agent_response") {
            const response = message.agent_response_event;
            const responseText =
              response &&
              typeof response === "object" &&
              !Array.isArray(response) &&
              typeof (response as Record<string, unknown>).agent_response ===
                "string"
                ? (response as Record<string, unknown>).agent_response
                : null;
            const text = typeof responseText === "string" ? responseText : null;
            if (text) {
              handleTranscriptFromClient("ai", text);
            }
          }

          if (type === "user_transcript") {
            const transcript = message.user_transcription_event;
            const userTranscript =
              transcript &&
              typeof transcript === "object" &&
              !Array.isArray(transcript) &&
              typeof (transcript as Record<string, unknown>).user_transcript ===
                "string"
                ? (transcript as Record<string, unknown>).user_transcript
                : null;
            const text =
              typeof userTranscript === "string" ? userTranscript : null;
            if (text) {
              handleTranscriptFromClient("user", text);
            }
          }
        } catch {
        }
      };

      socket.onerror = () => {
        setError("ElevenLabs agent connection failed.");
      };

      socket.onclose = () => {
        agentWsRef.current = null;
      };
    } catch {
      setError("Could not open ElevenLabs agent WebSocket.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <Badge
            variant="outline"
            className="border-indigo-200 text-indigo-700"
          >
            {callState === "connected"
              ? "Live"
              : callState === "connecting"
                ? "Connecting"
                : callState === "ended"
                  ? "Ended"
                  : "Idle"}
          </Badge>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <PhoneCall className="h-4 w-4 text-indigo-500" />
            {statusNote}
          </span>
          {session?.id && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">
              <Link2 className="h-3.5 w-3.5" />
              {session.id.slice(0, 8)}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Waves className="h-4 w-4 text-emerald-500" />
            {connectionCount > 0
              ? `${connectionCount} listeners`
              : "Private session"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleStart}
            disabled={isStarting || callState === "connected"}
            className="gap-2"
          >
            <Video className="h-4 w-4" />
            {callState === "connected" ? "Connected" : "Start call"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={handleEnd}
            disabled={callState !== "connected"}
          >
            End
          </Button>
        </div>
      </div>

      <Card className="border-slate-200 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <ClipboardPenLine className="h-4 w-4 text-slate-500" />
          <div>
            <p className="text-sm font-semibold text-slate-800">
              Call variables
            </p>
            <p className="text-xs text-slate-500">
              Passed to ElevenLabs dynamic_variables before the call starts.
            </p>
          </div>
        </div>
        <div className="grid gap-3 p-4 md:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-xs text-slate-600">
            <span>Cluster</span>
            <input
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={cluster}
              onChange={(e) => setCluster(e.target.value)}
              placeholder="global / us / eu-residency / in-residency"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-600">
            <span>Job role</span>
            <input
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={jobRole}
              onChange={(e) => setJobRole(e.target.value)}
              placeholder="e.g. Product Manager"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-600">
            <span>First name</span>
            <input
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="First name"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-600">
            <span>Last name</span>
            <input
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Last name"
            />
          </label>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card className="relative min-h-[320px] overflow-hidden border-slate-200 shadow-sm md:min-h-[520px]">
          <div className="absolute inset-0 bg-slate-950" />
          <video
            ref={userVideoRef}
            className="relative z-10 h-full w-full object-cover"
            autoPlay
            playsInline
            muted
          />
          {!micActive && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/70 text-sm text-slate-200">
              Camera preview will appear once you start the call
            </div>
          )}

          <div className="absolute left-4 top-4 z-30 rounded-xl bg-white/80 px-3 py-2 shadow">
            <div className="text-xs font-semibold text-slate-700">Agent</div>
            <div className="text-xs text-slate-600">{ELEVENLABS_AGENT_ID}</div>
          </div>

          <div className="absolute right-4 top-4 z-30">
            <div className="flex flex-col gap-2 rounded-xl bg-slate-900/70 p-3 text-white shadow-lg">
              <div className="text-xs uppercase tracking-wide text-slate-200">
                AI Interviewer
              </div>
              <p className="text-sm font-semibold leading-tight">
                {latestAiLine}
              </p>
            </div>
          </div>

          <div className="absolute left-0 right-0 bottom-0 z-30 flex items-center justify-between gap-3 bg-gradient-to-t from-black/70 via-black/20 to-transparent px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <Badge variant="secondary" className="bg-white/20 text-white">
                {callState === "connected"
                  ? "Live"
                  : callState === "connecting"
                    ? "Connecting"
                    : "Idle"}
              </Badge>
              <div className="flex flex-col text-xs text-slate-100">
                <span>{statusNote}</span>
                <span className="text-slate-200">
                  Latest you: {latestUserLine || "—"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div
                className={[
                  "rounded-full border px-3 py-1 text-xs font-semibold",
                  callState === "connecting"
                    ? "border-amber-200 bg-amber-100/60 text-amber-900"
                    : micActive
                      ? "border-emerald-200 bg-emerald-100/70 text-emerald-900"
                      : "border-white/30 bg-white/10 text-white",
                ].join(" ")}
              >
                {callState === "connecting"
                  ? "Connecting…"
                  : micActive
                    ? "Mic live"
                    : "Mic off"}
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={handleEnd}
                disabled={callState !== "connected"}
                className="bg-white text-slate-900 hover:bg-slate-100"
              >
                End
              </Button>
            </div>
          </div>
        </Card>

        <Card className="flex h-[400px] flex-col overflow-hidden border-slate-200 shadow-sm md:h-[640px]">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-500" />
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  Live transcript
                </p>
                <p className="text-xs text-slate-500">
                  Google Meet style: left = AI, right = you.
                </p>
              </div>
            </div>
            <div className="text-xs text-slate-500">
              {orderedTranscripts.length} turns
            </div>
          </div>

          <Conversation className="h-full">
            <ConversationContent className="pb-16">
              {orderedTranscripts.length === 0 ? (
                <div className="flex h-full items-center justify-center text-sm text-slate-500">
                  Start talking to see the transcripts.
                </div>
              ) : (
                orderedTranscripts.map((turn) => (
                  <div key={turn.id} className="flex w-full flex-col gap-1">
                    <Message from={turn.role === "user" ? "user" : "ai"}>
                      <MessageContent className="max-w-full">
                        <span className="block text-slate-800">
                          {turn.text}
                        </span>
                      </MessageContent>
                    </Message>
                    {turn.role !== "user" && (
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleCopy(turn.id, turn.text)}
                        >
                          {copiedId === turn.id ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>

          <div className="flex items-center gap-2 border-t border-slate-100 px-3 py-2">
            <input
              className="flex-1 rounded-md border border-slate-200 px-3 py-2 text-sm"
              placeholder="Type a message to the agent"
              value={textMessage}
              onChange={(e) => setTextMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSendText();
                }
              }}
            />
            <Button size="sm" onClick={handleSendText} className="gap-1">
              <Send className="h-4 w-4" />
              Send
            </Button>
          </div>
          {error && (
            <div className="border-t border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
