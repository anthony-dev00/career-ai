"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseSessionError, type SessionError } from "@/lib/session-errors";
import { showSessionError } from "@/components/usage/SessionErrorToast";
import { type SpeechSessionCreatePayload } from "@/types/speech-analysis";
import {
  appendLessonLaunchParams,
  parseSpeechLaunchLessonContext,
} from "@/lib/curriculum/tool-launch";
import { persistLiveToken } from "@/lib/speech/utils";

export default function CurriculumQuickLaunch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"launching" | "error">("launching");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const hasLaunchedRef = useRef(false);

  const launch = async () => {
    hasLaunchedRef.current = true;
    setStatus("launching");
    setErrorMessage(null);

    // Read params from URL
    const lessonLaunch = parseSpeechLaunchLessonContext(searchParams);

    // Script: try URL param first, fall back to sessionStorage for long scripts
    const scriptFromUrl = lessonLaunch.script;
    const scriptFromStorage =
      typeof window !== "undefined"
        ? window.sessionStorage.getItem("curriculum-speech-script")
        : null;
    const script = scriptFromUrl ?? scriptFromStorage ?? null;

    // Step 1: Request camera + mic — stop tracks immediately after permission is granted
    let mediaStream: MediaStream | null = null;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    } catch {
      setStatus("error");
      setErrorMessage(
        "Camera and microphone access is required to start a session. Please allow access and try again."
      );
      return;
    } finally {
      mediaStream?.getTracks().forEach((track) => track.stop());
    }

    // Step 2: Create session
    let sessionId: string;
    let token: string;
    let expiresAt: string | undefined;

    try {
      const response = await fetch("/api/speech/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cluster: lessonLaunch.careerCluster,
          job_role: lessonLaunch.role,
          script: script ?? null,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as SpeechSessionCreatePayload;

      if (!response.ok || !payload.session_id || !payload.token) {
        const parsed: SessionError = parseSessionError(response.status, payload);
        showSessionError(parsed);
        setStatus("error");
        setErrorMessage(parsed.message ?? "Failed to create session. Please try again.");
        return;
      }

      sessionId = payload.session_id;
      token = payload.token;
      expiresAt = payload.expires_at;
    } catch {
      setStatus("error");
      setErrorMessage("Failed to create session. Please check your connection and try again.");
      return;
    }

    // Step 3: Persist token and redirect
    persistLiveToken(sessionId, token, expiresAt);

    // Clean up sessionStorage script now that session is created
    if (scriptFromStorage && !scriptFromUrl) {
      window.sessionStorage.removeItem("curriculum-speech-script");
    }

    const next = new URLSearchParams();
    appendLessonLaunchParams(next, lessonLaunch);
    const qs = next.toString();
    router.push(`/speech/${sessionId}${qs ? `?${qs}` : ""}`);
  };

  useEffect(() => {
    if (!hasLaunchedRef.current) {
      void launch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status === "error") {
    return (
      <div
        className="flex min-h-[60vh] flex-col items-center justify-center gap-6 text-center"
        role="alert"
        aria-live="assertive"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
          <AlertCircle className="h-8 w-8 text-destructive" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-foreground">Unable to Start Session</h2>
          <p className="max-w-sm text-sm text-muted-foreground">{errorMessage}</p>
        </div>
        <Button onClick={() => void launch()} className="gap-2">
          <RefreshCw className="h-4 w-4" />
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center"
      aria-live="polite"
      aria-busy="true"
    >
      <Loader2 className="h-10 w-10 animate-spin text-primary" />
      <div className="space-y-1">
        <p className="text-base font-semibold text-foreground">Setting up your session…</p>
        <p className="text-sm text-muted-foreground">
          Please allow camera and microphone access when prompted.
        </p>
      </div>
    </div>
  );
}
