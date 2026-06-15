"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { CreditBanner } from "@/components/credits/CreditBanner";
import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";
import CurriculumQuickLaunch from "@/components/speech/new/CurriculumQuickLaunch";
import { SessionErrorDisplay } from "@/components/usage/SessionErrorDisplay";
import { showSessionError } from "@/components/usage/SessionErrorToast";
import { type SpeechSessionCreatePayload } from "@/types/speech-analysis";
import { persistLiveToken } from "@/lib/speech/utils";
import type { SessionError } from "@/lib/session-errors";
import { parseSessionError } from "@/lib/session-errors";
import {
  appendLessonLaunchParams,
  parseSpeechLaunchLessonContext,
} from "@/lib/curriculum/tool-launch";
import {
  CAREER_CLUSTERS,
  CAREER_CLUSTER_ROLES,
  type CareerCluster,
} from "@/types/simulations/data";
import type { CoachWarmupPlan } from "@/types/coach";

import {
  WizardShell,
  WizardHeader,
  WizardSidebar,
  WizardNav,
  WizardSideCard,
  WizardCoachAlert,
  StepTransition,
} from "@/components/wizard";
import { wizardTokens } from "@/components/wizard/tokens";


import { Step1CameraSetup } from "./steps/Step1CameraSetup";
import { Step2MicrophoneCheck } from "./steps/Step2MicrophoneCheck";
import { Step3Welcome } from "./steps/Step3Welcome";
import { Step4RoleContext } from "./steps/Step4RoleContext";
import { Step4bSlideUpload } from "./steps/Step4bSlideUpload";
import { Step5WarmupScript } from "./steps/Step5WarmupScript";
import { Step6ReadyToStart } from "./steps/Step6ReadyToStart";

/* ─── Types ─── */

type ScriptStreamPayload = {
  delta?: string;
  script?: string;
  generatedAt?: string;
  durationMinutes?: number;
  message?: string;
  detail?: string;
};

/* ─── Constants ─── */

const TOTAL_STEPS = 7;

const STEP_LABELS = [
  { label: "Camera Setup" },
  { label: "Microphone" },
  { label: "Welcome" },
  { label: "Role Context" },
  { label: "Upload Slides" },
  { label: "Warmup Script" },
  { label: "Ready to Start" },
] as const;

const STEP_META: Record<
  number,
  { title: string; description: string; label: string }
> = {
  1: {
    title: "Camera Setup",
    description: "Enable video so the coach can see you.",
    label: "Step 1 of 7",
  },
  2: {
    title: "Microphone Check",
    description: "Test your audio so your answers are heard clearly.",
    label: "Step 2 of 7",
  },
  3: {
    title: "Welcome",
    description: "Here’s what you’ll get from this session.",
    label: "Step 3 of 7",
  },
  4: {
    title: "Role Context",
    description: "Pick a career cluster and target role.",
    label: "Step 4 of 7",
  },
  5: {
    title: "Upload Slides",
    description: "Optionally upload your presentation for slide-by-slide feedback.",
    label: "Step 5 of 7",
  },
  6: {
    title: "Warmup Script",
    description: "Generate an optional warmup script, or skip.",
    label: "Step 6 of 7",
  },
  7: {
    title: "Ready to Start",
    description: "Review your setup and begin the session.",
    label: "Step 7 of 7",
  },
};

const COACH_TIPS: Record<number, string> = {
  1: "Good setup means better feedback during your session.",
  2: "Good setup means better feedback during your session.",
  3: "This is a safe space to practice and grow.",
  4: "Choose a role close to your career goals for best results.",
  5: "Slides are optional — skip to continue without presentation analysis.",
  6: "Scripts are optional but help warm up your voice.",
  7: "You’re all set! Take a breath and go for it.",
};

/* ─── Helpers ─── */

function resolveLessonCluster(value: string | null): CareerCluster | null {
  if (!value) return null;
  return CAREER_CLUSTERS.includes(value as CareerCluster)
    ? (value as CareerCluster)
    : null;
}

function buildWarmupPlanFromLesson(
  lessonLaunch: ReturnType<typeof parseSpeechLaunchLessonContext>,
): CoachWarmupPlan | null {
  const cluster = resolveLessonCluster(lessonLaunch.careerCluster);
  if (!cluster || !lessonLaunch.script || !lessonLaunch.role) {
    return null;
  }
  return {
    cluster,
    role: lessonLaunch.role,
    durationMinutes: 1,
    generatedAt: new Date().toISOString(),
    script: lessonLaunch.script,
  };
}

/* ─── Main Component ─── */

export function SpeechCoachClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  /* ─── Lesson context ─── */
  const lessonLaunch = useMemo(
    () => parseSpeechLaunchLessonContext(searchParams),
    [searchParams],
  );
  const lessonCluster = useMemo(
    () => resolveLessonCluster(lessonLaunch.careerCluster),
    [lessonLaunch.careerCluster],
  );
  const lessonWarmupPlan = useMemo(
    () => buildWarmupPlanFromLesson(lessonLaunch),
    [lessonLaunch],
  );

  /* ─── Wizard step ─── */
  const [currentStep, setCurrentStep] = useState(1);

  /* ─── Camera state ─── */
  const [isCameraOn, setIsCameraOn] = useState(false);

  /* ─── Mic state ─── */
  const [isMicReady, setIsMicReady] = useState(false);
  const [isMicTesting, setIsMicTesting] = useState(false);

  /* ─── Career selection state ─── */
  const [selectedCluster, setSelectedCluster] = useState<CareerCluster | "">("");
  const [selectedRole, setSelectedRole] = useState("");

  /* ─── Script state ─── */
  const [warmupPlan, setWarmupPlan] = useState<CoachWarmupPlan | null>(null);
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  /* ─── Session state ─── */
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [sessionError, setSessionError] = useState<SessionError | null>(null);

  // Created eagerly at step 4→5 transition so slide upload has a sessionId
  const [earlySessionId, setEarlySessionId] = useState<string | null>(null);
  const [earlySessionToken, setEarlySessionToken] = useState<{ token: string; expires_at: string } | null>(null);
  const [isCreatingEarlySession, setIsCreatingEarlySession] = useState(false);
  const [hasUploadedSlides, setHasUploadedSlides] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  const isCurriculumLaunch = searchParams.get("curriculum") === "true";

  /* ─── Derived state ─── */
  const canStartSession =
    (isCameraOn || hasUploadedSlides) && isMicReady && !!selectedCluster && !!selectedRole;
  const clusterAndRoleReady = !!selectedCluster && !!selectedRole;

  /* ─── Lesson-driven effects ─── */
  useEffect(() => {
    if (lessonCluster) {
      setSelectedCluster((current) => current || lessonCluster);
    }
  }, [lessonCluster]);

  useEffect(() => {
    if (lessonLaunch.role) {
      const resolvedCluster = selectedCluster || lessonCluster;
      const validRoles = resolvedCluster
        ? (CAREER_CLUSTER_ROLES[resolvedCluster] ?? [])
        : [];
      const roleIsValid = validRoles.includes(lessonLaunch.role);
      setSelectedRole((current) => {
        if (current) return current;
        return roleIsValid ? (lessonLaunch.role ?? "") : "";
      });
    }
  }, [lessonLaunch.role, lessonCluster, selectedCluster]);

  // Reset generated script when role or cluster changes, but preserve scripts
  // supplied by a lesson launch while the launch role/cluster still match.
  useEffect(() => {
    setGenerationError(null);
    if (
      lessonWarmupPlan &&
      selectedCluster === lessonWarmupPlan.cluster &&
      selectedRole === lessonWarmupPlan.role
    ) {
      setWarmupPlan(lessonWarmupPlan);
      return;
    }
    setWarmupPlan(null);
  }, [selectedRole, selectedCluster, lessonWarmupPlan]);

  // Cleanup: abort streaming fetch on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  /* ─── Eager session creation (step 4 → 5) ─── */
  const createEarlySession = useCallback(async () => {
    if (earlySessionId || !selectedCluster || !selectedRole) return;
    setIsCreatingEarlySession(true);
    // 8-second hard cap so the UI never hangs if the Deepgram token endpoint
    // is slow. If this times out the session is created normally at step 7.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetch("/api/speech/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cluster: selectedCluster,
          job_role: selectedRole,
          script: null,
          presentation_mode: false,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const payload = (await res.json().catch(() => ({}))) as SpeechSessionCreatePayload;
      if (!res.ok || !payload.session_id || !payload.token) {
        const parsed = parseSessionError(res.status, payload);
        showSessionError(parsed);
        setSessionError(parsed);
        return;
      }
      setEarlySessionId(payload.session_id);
      setEarlySessionToken({ token: payload.token, expires_at: payload.expires_at ?? "" });
    } catch {
      // Non-fatal — if early creation fails or times out, session is created normally at step 7
    } finally {
      clearTimeout(timeoutId);
      setIsCreatingEarlySession(false);
    }
  }, [earlySessionId, selectedCluster, selectedRole]);

  /* ─── Script generation with SSE streaming ─── */
  const handleGenerateScript = useCallback(async () => {
    if (!selectedCluster || !selectedRole) return;
    setIsGeneratingScript(true);
    setGenerationError(null);

    // Abort any in-flight request before starting a new one
    abortControllerRef.current?.abort();

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const cluster = selectedCluster;
    const role = selectedRole;

    const initialGeneratedAt = new Date().toISOString();
    setWarmupPlan({
      cluster,
      role,
      durationMinutes: 1,
      generatedAt: initialGeneratedAt,
      script: "",
    });

    try {
      const response = await fetch("/api/speech/transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "script",
          cluster,
          role,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as ScriptStreamPayload;
        throw new Error(payload.detail || payload.message || "Failed to generate script");
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/event-stream")) {
        const data = await response.json();
        setWarmupPlan(data as CoachWarmupPlan);
        return;
      }

      if (!response.body) throw new Error("Empty stream response.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let aggregatedScript = "";
      let generatedAt = initialGeneratedAt;
      let durationMinutes = 1;

      const pushUpdate = (script: string) => {
        setWarmupPlan({
          cluster,
          role,
          durationMinutes,
          generatedAt,
          script,
        });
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

        let sep = buffer.indexOf("\n\n");
        while (sep !== -1) {
          const rawEvent = buffer.slice(0, sep).trim();
          buffer = buffer.slice(sep + 2);

          if (rawEvent.length > 0) {
            let eventName = "message";
            const dataLines: string[] = [];
            for (const line of rawEvent.split(/\r?\n/)) {
              if (line.startsWith("event:")) eventName = line.slice("event:".length).trim();
              else if (line.startsWith("data:")) dataLines.push(line.slice("data:".length).trim());
            }

            let payload: ScriptStreamPayload = {};
            try {
              payload = dataLines.join("\n") ? JSON.parse(dataLines.join("\n")) : {};
            } catch (e) {
              console.error(
                "Failed to parse server JSON in SpeechCoachClient",
                e,
                dataLines.join("\n"),
              );
              payload = {};
            }

            if (eventName === "script_delta") {
              const delta = typeof payload.delta === "string" ? payload.delta : "";
              if (delta) {
                aggregatedScript += delta;
                pushUpdate(aggregatedScript);
              }
            } else if (eventName === "script_complete") {
              if (payload.generatedAt) generatedAt = payload.generatedAt;
              if (typeof payload.durationMinutes === "number") durationMinutes = payload.durationMinutes;
              if (typeof payload.script === "string") aggregatedScript = payload.script;
              pushUpdate(aggregatedScript);
            } else if (eventName === "error") {
              throw new Error(payload.message || "Script generation failed.");
            }
          }

          sep = buffer.indexOf("\n\n");
        }
      }

      if (!aggregatedScript.trim()) throw new Error("No script returned");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setGenerationError(
        error instanceof Error ? error.message : "Failed to generate script. Please try again.",
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsGeneratingScript(false);
    }
  }, [selectedCluster, selectedRole]);

  /* ─── Session creation ─── */
  const handleStartSession = useCallback(async () => {
    if (!canStartSession || !selectedCluster || !selectedRole) return;

    setIsCreatingSession(true);
    setSessionError(null);

    try {
      const script =
        warmupPlan?.script?.trim() ||
        (selectedCluster === lessonCluster && selectedRole === lessonLaunch.role
          ? lessonLaunch.script?.trim()
          : null) ||
        null;

      let sessionId: string;
      let token: string;
      let expires_at: string | undefined;

      if (earlySessionId && earlySessionToken) {
        // Always patch cluster/role so they reflect any changes made after the
        // early session was created, and include the script if one was generated.
        await fetch(`/api/speech/sessions/${earlySessionId}/patch`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cluster: selectedCluster, job_role: selectedRole, script }),
        }).catch(() => {/* non-fatal */});
        sessionId = earlySessionId;

        // Refresh the Deepgram token if it will expire within 60 seconds —
        // it was minted at the step 4→5 transition and the user may have spent
        // time on the warmup script or slide upload before reaching step 7.
        const expiryMs = earlySessionToken.expires_at ? new Date(earlySessionToken.expires_at).getTime() : null;
        if (!expiryMs || expiryMs - Date.now() < 60_000) {
          const refreshRes = await fetch(`/api/speech/sessions/${earlySessionId}/token`, { method: "POST" });
          const refreshPayload = (await refreshRes.json().catch(() => ({}))) as { token?: string; expires_at?: string };
          token = refreshPayload.token ?? earlySessionToken.token;
          expires_at = refreshPayload.expires_at ?? earlySessionToken.expires_at;
        } else {
          token = earlySessionToken.token;
          expires_at = earlySessionToken.expires_at;
        }
      } else {
        const response = await fetch("/api/speech/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cluster: selectedCluster,
            job_role: selectedRole,
            script,
            presentation_mode: false,
          }),
        });

        const payload = (await response.json().catch(() => ({}))) as SpeechSessionCreatePayload;
        if (!response.ok || !payload.session_id || !payload.token) {
          const parsed = parseSessionError(response.status, payload);
          showSessionError(parsed);
          setSessionError(parsed);
          return;
        }
        sessionId = payload.session_id;
        token = payload.token;
        expires_at = payload.expires_at;
      }

      persistLiveToken(sessionId, token, expires_at);
      const next = new URLSearchParams();
      appendLessonLaunchParams(next, lessonLaunch);
      const qs = next.toString();
      router.push(`/speech/${sessionId}${qs ? `?${qs}` : ""}`);
    } catch (error) {
      const fallback: SessionError = {
        kind: "generic",
        message:
          error instanceof Error ? error.message : "Failed to create speech session",
      };
      showSessionError(fallback);
      setSessionError(fallback);
    } finally {
      setIsCreatingSession(false);
    }
  }, [canStartSession, selectedCluster, selectedRole, warmupPlan, lessonCluster, lessonLaunch, router, earlySessionId, earlySessionToken]);

  /* ─── Step gating ─── */
  const isNextEnabled = useMemo(() => {
    switch (currentStep) {
      case 1:
        return isCameraOn || hasUploadedSlides;
      case 2:
        return isMicReady;
      case 3:
        return true;
      case 4:
        return clusterAndRoleReady;
      case 5:
        return !isCreatingEarlySession; // slide upload is always skippable
      case 6:
        return true;
      case 7:
        return canStartSession;
      default:
        return false;
    }
  }, [currentStep, isCameraOn, isMicReady, clusterAndRoleReady, canStartSession, isCreatingEarlySession, hasUploadedSlides]);

  const nextLabel = useMemo(() => {
    if (currentStep === 5) return "Continue";
    if (currentStep === 6) {
      return warmupPlan?.script ? "Continue" : "Skip and continue";
    }
    if (currentStep === 7) return "Begin Session";
    return "Next";
  }, [currentStep, warmupPlan]);

  const handleNext = useCallback(() => {
    if (currentStep === 7) {
      handleStartSession();
      return;
    }
    if (currentStep === 4) {
      // Kick off early session creation so slide upload has a sessionId ready
      createEarlySession();
    }
    setCurrentStep((s) => Math.min(s + 1, TOTAL_STEPS));
  }, [currentStep, handleStartSession, createEarlySession]);

  const handleBack = useCallback(() => {
    // Navigating back from the slide upload step (5) discards the early session
    // so that if the user changes cluster/role on step 4 and advances again, a
    // fresh session is created with the updated values.
    if (currentStep === 5) {
      setEarlySessionId(null);
      setEarlySessionToken(null);
      setHasUploadedSlides(false);
    }
    setCurrentStep((s) => Math.max(s - 1, 1));
  }, [currentStep]);

  /* ─── Step content renderer ─── */
  const stepContent = useMemo(() => {
    switch (currentStep) {
      case 1:
        return (
          <Step1CameraSetup
            isCameraOn={isCameraOn}
            setIsCameraOn={setIsCameraOn}
          />
        );
      case 2:
        return (
          <Step2MicrophoneCheck
            isMicReady={isMicReady}
            isMicTesting={isMicTesting}
            setIsMicReady={setIsMicReady}
            setIsMicTesting={setIsMicTesting}
          />
        );
      case 3:
        return <Step3Welcome />;
      case 4:
        return (
          <Step4RoleContext
            selectedCluster={selectedCluster}
            selectedRole={selectedRole}
            onSelectCluster={(c) => {
              setSelectedCluster(c);
              setSelectedRole("");
            }}
            onSelectRole={setSelectedRole}
          />
        );
      case 5:
        return (
          <Step4bSlideUpload
            sessionId={earlySessionId}
            onUploaded={() => setHasUploadedSlides(true)}
            onCleared={() => setHasUploadedSlides(false)}
          />
        );
      case 6:
        return (
          <Step5WarmupScript
            warmupPlan={warmupPlan}
            isGeneratingScript={isGeneratingScript}
            generationError={generationError}
            onGenerate={handleGenerateScript}
          />
        );
      case 7:
        return (
          <Step6ReadyToStart
            isCameraOn={isCameraOn}
            isMicReady={isMicReady}
            selectedCluster={selectedCluster}
            selectedRole={selectedRole}
            warmupPlan={warmupPlan}
          />
        );
      default:
        return null;
    }
  }, [
    currentStep,
    isCameraOn,
    isMicReady,
    isMicTesting,
    selectedCluster,
    selectedRole,
    warmupPlan,
    isGeneratingScript,
    generationError,
    handleGenerateScript,
    earlySessionId,
  ]);

  /* ─── Curriculum quick-launch bypass ─── */
  if (isCurriculumLaunch) {
    return (
      <div className="space-y-6">
        <ReturnToLesson className="w-fit" />
        <CreditBanner />
        <CurriculumQuickLaunch />
      </div>
    );
  }

  const meta = STEP_META[currentStep];

  return (
    <div className="relative flex min-h-0 flex-col">
      {lessonLaunch.fromLesson ? <ReturnToLesson className="w-fit" /> : null}
      <CreditBanner />

      <SessionErrorDisplay error={sessionError} />

      <WizardShell
        header={
          <WizardHeader
            stepNum={currentStep}
            totalSteps={TOTAL_STEPS}
            label={meta.label}
            title={meta.title}
            description={meta.description}
          />
        }
        main={
          <div data-tour="speech-new">
            <StepTransition stepKey={currentStep}>{stepContent}</StepTransition>
            <WizardCoachAlert>
              {COACH_TIPS[currentStep]}
            </WizardCoachAlert>
          </div>
        }
        side={
          <>
            <WizardSidebar
              steps={STEP_LABELS}
              currentIndex={currentStep - 1}
              title="Speech Setup"
            />
            <WizardSideCard title="Progress">
              <div className="flex items-center justify-between text-[12px]">
                <span className={wizardTokens.textSecondary}>Completed</span>
                <span className={`font-bold ${wizardTokens.textPrimary}`}>
                  {
                    [
                      isCameraOn,
                      isMicReady,
                      clusterAndRoleReady,
                      Boolean(warmupPlan?.script),
                    ].filter(Boolean).length
                  }
                  /4
                </span>
              </div>
            </WizardSideCard>
          </>
        }
        nav={
          <WizardNav
            nextLabel={nextLabel}
            nextDisabled={!isNextEnabled}
            canBack={currentStep > 1}
            onBack={handleBack}
            onNext={handleNext}
            isProcessing={(currentStep === 7 && isCreatingSession) || (currentStep === 5 && isCreatingEarlySession)}
          />
        }
      />
    </div>
  );
}
