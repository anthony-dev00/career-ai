"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { publicEnv } from "@/lib/env/public";
import { type InterviewCameraChooserState } from "@/components/interview/InterviewCameraChooser";
import {
  CAREER_CLUSTERS,
  CAREER_CLUSTER_ROLES,
  type CareerCluster,
} from "@/types/simulations/data";
import type { SessionError } from "@/lib/session-errors";
import { parseSessionError } from "@/lib/session-errors";
import { showSessionError } from "@/components/usage/SessionErrorToast";
import { SessionErrorDisplay } from "@/components/usage/SessionErrorDisplay";
import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";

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
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import { StartTutorialButton } from "@/components/tour/StartTutorialButton";

import { Step1CameraSetup } from "./steps/Step1CameraSetup";
import { Step2MicrophoneCheck } from "./steps/Step2MicrophoneCheck";
import { Step3MeetJamil } from "./steps/Step3MeetJamil";
import { Step4RoleContext } from "./steps/Step4RoleContext";
import { Step5ReadyToStart } from "./steps/Step5ReadyToStart";

/* ── Constants ── */

type Props = {
  defaultFirstName?: string;
  defaultLastName?: string;
};

type LessonLaunchContext = {
  role: string;
  careerCluster: string;
  script: string;
};

const JAMIL_VOICE_PREVIEW_URL =
  "https://storage.googleapis.com/eleven-public-prod/database/user/user_1801kfh0pcjffcgt4hnavkgkq5dw/voices/IN0Qn4eo2nsu1Mnnp6tu/a381e737-46a0-4c81-a551-44d658a6f89f.mp3";
const JAMIL_NAME = "Jamil Thorne";
const JAMIL_TRAITS = ["Bold voice", "Energetic", "Formal", "Direct"] as const;

const TOTAL_STEPS = 5;

const STEP_LABELS = [
  { label: "Camera Setup" },
  { label: "Microphone" },
  { label: "Meet Jamil" },
  { label: "Role Context" },
  { label: "Ready to Start" },
] as const;

const STEP_TITLES: Record<number, { title: string; description: string }> = {
  1: {
    title: "Camera Setup",
    description: "Enable video so our AI Interviewer can see you",
  },
  2: {
    title: "Microphone Check",
    description: "Test your audio so your answers are heard clearly",
  },
  3: {
    title: "Meet Jamil",
    description: "Get to know your AI interviewer before you begin",
  },
  4: {
    title: "Role Context",
    description: "Choose your career path for targeted interview questions",
  },
  5: {
    title: "Ready to Start",
    description: "Review your setup and begin the interview",
  },
};

function decodeLessonLaunchContext(
  value: string | null,
): LessonLaunchContext | null {
  if (!value) return null;

  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Record<
      string,
      unknown
    >;

    if (
      typeof parsed.role !== "string" ||
      typeof parsed.careerCluster !== "string" ||
      typeof parsed.script !== "string"
    ) {
      return null;
    }

    return {
      role: parsed.role,
      careerCluster: parsed.careerCluster,
      script: parsed.script,
    };
  } catch {
    return null;
  }
}

/* ── Main Component ── */

export function NewInterviewClient({
  defaultFirstName = "",
  defaultLastName = "",
}: Props) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const hydratedFromQueryRef = useRef(false);

  /* ── Lesson context ── */
  const lessonLaunchId =
    searchParams.get("fromLesson") ?? searchParams.get("curriculumLessonId");
  const isFromLesson = Boolean(lessonLaunchId);
  const lessonLaunchContext = useMemo(
    () => decodeLessonLaunchContext(searchParams.get("context")),
    [searchParams],
  );

  /* ── Wizard step ── */
  const [currentStep, setCurrentStep] = useState(1);

  /* ── Setup state ── */
  const [selectedCluster, setSelectedCluster] = useState<CareerCluster | "">(
    "",
  );
  const [selectedRole, setSelectedRole] = useState("");
  const [cameraSetup, setCameraSetup] = useState<InterviewCameraChooserState>({
    previewActive: false,
    allowProceedWithoutCamera: false,
    noCameraDetected: false,
    permissionState: "unknown",
    deviceCount: 0,
    selectedDeviceId: undefined,
    diagnostic: null,
  });
  const [isMicReady, setIsMicReady] = useState(false);
  const [isMicTesting, setIsMicTesting] = useState(false);
  const hasPreviewedVoice = false;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<SessionError | null>(null);

  const isCameraOn = cameraSetup.previewActive;
  const isCameraRequirementSatisfied =
    cameraSetup.previewActive || cameraSetup.allowProceedWithoutCamera;

  /* ── Hydrate from query params ── */
  useEffect(() => {
    if (hydratedFromQueryRef.current) return;

    const micFromQuery = searchParams.get("mic");
    const clusterFromQuery =
      lessonLaunchContext?.careerCluster ?? searchParams.get("cluster");
    const jobFromQuery =
      lessonLaunchContext?.role ??
      searchParams.get("job") ??
      searchParams.get("role");

    if (micFromQuery?.toLowerCase() === "true") {
      setIsMicReady(true);
    }

    const matchedCluster = CAREER_CLUSTERS.find(
      (cluster) => cluster === clusterFromQuery,
    );
    if (matchedCluster) {
      setSelectedCluster(matchedCluster);

      if (jobFromQuery) {
        const clusterRoles = CAREER_CLUSTER_ROLES[matchedCluster] ?? [];
        if (clusterRoles.includes(jobFromQuery)) {
          setSelectedRole(jobFromQuery);
        }
      }
    }

    hydratedFromQueryRef.current = true;
  }, [lessonLaunchContext, searchParams]);

  /* ── Sync state to query params ── */
  useEffect(() => {
    if (!hydratedFromQueryRef.current) return;

    const nextParams = new URLSearchParams(searchParams.toString());

    const setQueryParam = (key: string, value: string | null) => {
      const currentValue = nextParams.get(key);

      if (!value) {
        if (currentValue !== null) {
          nextParams.delete(key);
          return true;
        }
        return false;
      }

      if (currentValue !== value) {
        nextParams.set(key, value);
        return true;
      }

      return false;
    };

    let changed = false;
    changed =
      setQueryParam(
        "camera",
        isCameraOn
          ? "true"
          : cameraSetup.allowProceedWithoutCamera
            ? "waived"
            : null,
      ) || changed;
    changed = setQueryParam("mic", isMicReady ? "true" : null) || changed;
    changed = setQueryParam("cluster", selectedCluster || null) || changed;
    changed =
      setQueryParam(
        "job",
        selectedCluster && selectedRole ? selectedRole : null,
      ) || changed;

    if (!changed) return;

    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, {
      scroll: false,
    });
  }, [
    cameraSetup.allowProceedWithoutCamera,
    isCameraOn,
    isMicReady,
    pathname,
    router,
    searchParams,
    selectedCluster,
    selectedRole,
  ]);

  /* ── Step gating ── */
  const isNextDisabled = useMemo(() => {
    switch (currentStep) {
      case 1:
        return !isCameraRequirementSatisfied;
      case 2:
        return !isMicReady;
      case 3:
        return false;
      case 4:
        return !(selectedCluster && selectedRole);
      case 5:
        return true; // submit-only step
      default:
        return true;
    }
  }, [
    currentStep,
    isCameraRequirementSatisfied,
    isMicReady,
    selectedCluster,
    selectedRole,
  ]);

  const handleNext = useCallback(() => {
    if (currentStep < TOTAL_STEPS) {
      setCurrentStep((s) => s + 1);
    }
  }, [currentStep]);

  const handleBack = useCallback(() => {
    if (currentStep > 1) {
      setCurrentStep((s) => s - 1);
    }
  }, [currentStep]);

  /* ── Submit (byte-identical to original) ── */
  const handleCreate = async () => {
    if (!selectedCluster || !selectedRole) return;

    setLoading(true);
    setError(null);
    try {
      const curriculumClassId = searchParams.get("curriculumClassId");
      const curriculumLessonId = searchParams.get("curriculumLessonId");
      const returnTo = searchParams.get("returnTo");

      const res = await fetch("/api/interview/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: publicEnv("NEXT_PUBLIC_ELEVENLABS_AGENT_ID") ?? undefined,
          job_role: selectedRole,
          cluster: selectedCluster,
          first_name: defaultFirstName,
          last_name: defaultLastName,
          metadata: {
            interviewer: {
              id: "jamil-thorne",
              name: JAMIL_NAME,
              style: JAMIL_TRAITS.join(", ").toLowerCase(),
              voicePreviewUrl: JAMIL_VOICE_PREVIEW_URL,
            },
            setup: {
              cameraEnabled: isCameraOn,
              cameraBypassAllowed: cameraSetup.allowProceedWithoutCamera,
              cameraPermissionState: cameraSetup.permissionState,
              micVerified: isMicReady,
              voicePreviewed: hasPreviewedVoice,
            },
            ...(isFromLesson
              ? {
                  curriculum: {
                    fromLesson: lessonLaunchId,
                    curriculumClassId,
                    curriculumLessonId,
                    returnTo,
                    ...(lessonLaunchContext ?? {}),
                  },
                  dynamicVariables: {
                    from_lesson: true,
                    target_role: lessonLaunchContext?.role ?? undefined,
                    industry: lessonLaunchContext?.careerCluster ?? undefined,
                    question_focus: lessonLaunchContext?.script ?? undefined,
                  },
                }
              : {}),
          },
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        session?: { id?: string };
      };
      if (!res.ok) {
        const parsed = parseSessionError(res.status, payload);
        showSessionError(parsed);
        setError(parsed);
        return;
      }
      const id = payload.session?.id;
      if (!id) throw new Error("Missing session id");
      const nextParams = new URLSearchParams({
        cluster: selectedCluster,
        role: selectedRole,
      });
      if (curriculumClassId)
        nextParams.set("curriculumClassId", curriculumClassId);
      if (curriculumLessonId)
        nextParams.set("curriculumLessonId", curriculumLessonId);
      if (returnTo) nextParams.set("returnTo", returnTo);
      if (lessonLaunchId) nextParams.set("fromLesson", lessonLaunchId);
      const encodedContext = searchParams.get("context");
      if (encodedContext) nextParams.set("context", encodedContext);
      router.push(`/interview/${id}?${nextParams.toString()}`);
    } catch (e) {
      const fallback: SessionError = {
        kind: "generic",
        message: e instanceof Error ? e.message : "Unable to start interview",
      };
      showSessionError(fallback);
      setError(fallback);
    } finally {
      setLoading(false);
    }
  };

  /* ── Render ── */
  const stepMeta = STEP_TITLES[currentStep];

  return (
    <div
      ref={rootRef}
      className="relative flex min-h-0 flex-1 flex-col"
      data-tour="interview-header"
    >
      {/* Return-to-lesson banner — ABOVE the shell */}
      {isFromLesson && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              Launched from lesson
            </p>
            {lessonLaunchContext && (
              <p className="text-sm text-muted-foreground">
                {lessonLaunchContext.careerCluster} &middot;{" "}
                {lessonLaunchContext.role}
                {lessonLaunchContext.script
                  ? ` · Focus: ${lessonLaunchContext.script}`
                  : ""}
              </p>
            )}
          </div>
          <ReturnToLesson className="shrink-0" />
        </div>
      )}

      <SessionErrorDisplay error={error} />
      <div className="flex justify-end mb-4">
        <StartTutorialButton moduleId="interview" />
      </div>

      <WizardShell
        header={
          <WizardHeader
            stepNum={currentStep}
            totalSteps={TOTAL_STEPS}
            title={stepMeta.title}
            description={stepMeta.description}
          />
        }
        main={
          <div data-tour="interview-new">
            <div data-tour="interview-start">
              <StepTransition stepKey={currentStep}>
                {currentStep === 1 && (
                  <Step1CameraSetup
                    cameraSetup={cameraSetup}
                    setCameraSetup={setCameraSetup}
                  />
                )}
                {currentStep === 2 && (
                  <Step2MicrophoneCheck
                    isMicReady={isMicReady}
                    isMicTesting={isMicTesting}
                    setIsMicReady={setIsMicReady}
                    setIsMicTesting={setIsMicTesting}
                  />
                )}
                {currentStep === 3 && <Step3MeetJamil />}
                {currentStep === 4 && (
                  <Step4RoleContext
                    selectedCluster={selectedCluster}
                    selectedRole={selectedRole}
                    onSelectCluster={(cluster) => {
                      setSelectedCluster(cluster);
                      setSelectedRole("");
                    }}
                    onSelectRole={setSelectedRole}
                  />
                )}
                {currentStep === 5 && (
                  <Step5ReadyToStart
                    cameraOn={isCameraOn}
                    cameraWaived={cameraSetup.allowProceedWithoutCamera}
                    micReady={isMicReady}
                    selectedCluster={selectedCluster}
                    selectedRole={selectedRole}
                    loading={loading}
                    onStart={handleCreate}
                  />
                )}
              </StepTransition>
              <WizardCoachAlert>
                Take one calm breath before you start speaking. It helps your
                mind slow down and your words come out more clearly.
              </WizardCoachAlert>
            </div>
          </div>
        }
        side={
          <>
            <WizardSidebar
              steps={STEP_LABELS}
              currentIndex={currentStep - 1}
              title="Interview Setup"
            />
            <WizardSideCard title="Progress">
              <div className="flex items-center justify-between text-[12px]">
                <span className={wizardTokens.textSecondary}>Completed</span>
                <span className={`font-bold ${wizardTokens.textPrimary}`}>
                  {
                    [
                      isCameraRequirementSatisfied,
                      isMicReady,
                      Boolean(selectedCluster && selectedRole),
                    ].filter(Boolean).length
                  }
                  /3
                </span>
              </div>
            </WizardSideCard>
          </>
        }
        nav={
          currentStep < TOTAL_STEPS ? (
            <WizardNav
              canBack={currentStep > 1}
              onBack={handleBack}
              onNext={handleNext}
              nextDisabled={isNextDisabled}
            />
          ) : null
        }
      />
      <ModuleTourWrapper moduleId="interview" enabled={true} />
    </div>
  );
}
