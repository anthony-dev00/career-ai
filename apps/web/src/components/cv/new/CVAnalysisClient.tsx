"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Step1Upload } from "@/components/cv/new/Step1Upload";
import { Step2TargetRole } from "@/components/cv/new/Step2TargetRole";
import {
  WizardShell,
  WizardHeader,
  WizardSidebar,
  WizardNav,
  WizardSideCard,
} from "@/components/wizard";
import { wizardTokens } from "@/components/wizard/tokens";
import {
  CVFile,
  UploadState,
  CVAnalysisSessionFrontend,
} from "@/types/cv";
import { getSession } from "@/lib/auth/client";
import { type CareerCluster } from "@/types/simulations/data";
import { CreditBanner } from "@/components/credits/CreditBanner";
import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";
import type { SessionError } from "@/lib/session-errors";
import { parseSessionError } from "@/lib/session-errors";
import { showSessionError } from "@/components/usage/SessionErrorToast";
import { buildCurriculumCvParams } from "@/lib/cv/params";
import { SessionErrorDisplay } from "@/components/usage/SessionErrorDisplay";
import { Shield, Check, Loader2 } from "lucide-react";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";

type CareerClusterRolesMap = Record<CareerCluster, readonly string[]>;

type CVAnalysisClientProps = {
  careerClusters: readonly CareerCluster[];
  careerClusterRoles: CareerClusterRolesMap;
};

type CurriculumLaunchMode = "blank" | "upload";

type CvCurriculumLaunchContext = {
  mode?: CurriculumLaunchMode;
  rubricFocus?: string;
  cluster?: string;
  role?: string;
};

type WizardStep = 1 | 2;

const CV_STEPS = [
  { label: "Upload Resume" },
  { label: "Target Role" },
  { label: "Analyze Resume" },
  { label: "Review Results" },
  { label: "Apply Changes" },
] as const;

const TOTAL_STEPS = CV_STEPS.length;

const ANALYSIS_HINTS = [
  "Checking ATS compatibility…",
  "Looking for action verbs…",
  "Comparing to target role…",
] as const;

function decodeCvLaunchContext(encodedContext: string | null): CvCurriculumLaunchContext | null {
  if (!encodedContext) {
    return null;
  }

  try {
    const binary = atob(encodedContext);
    const bytes = Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;

    return {
      mode:
        parsed.mode === "blank" || parsed.mode === "upload"
          ? parsed.mode
          : undefined,
      rubricFocus:
        typeof parsed.rubricFocus === "string" && parsed.rubricFocus.trim().length > 0
          ? parsed.rubricFocus
          : undefined,
      cluster:
        typeof parsed.cluster === "string" && parsed.cluster.trim().length > 0
          ? parsed.cluster
          : undefined,
      role:
        typeof parsed.role === "string" && parsed.role.trim().length > 0
          ? parsed.role
          : undefined,
    };
  } catch {
    return null;
  }
}

export function CVAnalysisClient({
  careerClusters,
  careerClusterRoles,
}: CVAnalysisClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fileRef = useRef<File | null>(null);
  const hydratedFromQueryRef = useRef(false);
  const blankLaunchRef = useRef(false);
  const analyzeAbortRef = useRef<AbortController | null>(null);

  const formatFileSize = useCallback((bytes?: number) => {
    if (!bytes) return "0 KB";
    const units = ["Bytes", "KB", "MB", "GB"];
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const value = bytes / Math.pow(k, i);
    return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
  }, []);

  const [currentStep, setCurrentStep] = useState<WizardStep>(1);

  const [session, setSession] = useState<CVAnalysisSessionFrontend>({
    id: null,
    file: null,
    uploadState: "idle",
    analysisData: null,
    error: null,
    createdAt: null,
    completedAt: null,
  });
  const [sessionError, setSessionError] = useState<SessionError | null>(null);
  const [careerArea, setCareerArea] = useState<CareerCluster | "">("");
  const [targetRole, setTargetRole] = useState<string>("");
  const [blankLaunchError, setBlankLaunchError] = useState<string | null>(null);
  const [hintIndex, setHintIndex] = useState(0);

  const launchLessonId =
    searchParams.get("fromLesson") ?? searchParams.get("curriculumLessonId");
  const launchClassId =
    searchParams.get("classId") ?? searchParams.get("curriculumClassId");
  const launchContext = decodeCvLaunchContext(searchParams.get("context"));
  const launchMode: CurriculumLaunchMode =
    launchContext?.mode === "blank" ? "blank" : "upload";
  const rubricFocus = launchContext?.rubricFocus ?? null;

  useEffect(() => {
    if (hydratedFromQueryRef.current) return;

    const clusterFromQuery = searchParams.get("cluster") ?? launchContext?.cluster ?? null;
    const roleFromQuery = searchParams.get("role") ?? launchContext?.role ?? null;

    const matchedCluster =
      careerClusters.find((cluster) => cluster === clusterFromQuery) ??
      (clusterFromQuery && clusterFromQuery in careerClusterRoles
        ? (clusterFromQuery as CareerCluster)
        : null);

    if (matchedCluster) {
      setCareerArea(matchedCluster);
      if (roleFromQuery) {
        const clusterRoles = careerClusterRoles[matchedCluster] ?? [];
        if (clusterRoles.includes(roleFromQuery)) {
          setTargetRole(roleFromQuery);
        }
      }
    }

    hydratedFromQueryRef.current = true;
  }, [careerClusterRoles, careerClusters, launchContext, searchParams]);

  useEffect(() => {
    if (!hydratedFromQueryRef.current) return;
    const roles = careerClusterRoles[careerArea] ?? [];
    if (targetRole && !roles.includes(targetRole)) {
      setTargetRole("");
    }
  }, [careerArea, careerClusterRoles, targetRole]);

  useEffect(() => {
    if (!hydratedFromQueryRef.current) return;

    const nextParams = new URLSearchParams(searchParams.toString());
    const setQueryParam = (key: string, value: string | null) => {
      const currentValue = nextParams.get(key);
      if (!value) {
        if (currentValue !== null) { nextParams.delete(key); return true; }
        return false;
      }
      if (currentValue !== value) { nextParams.set(key, value); return true; }
      return false;
    };

    let changed = false;
    changed = setQueryParam("cluster", careerArea || null) || changed;
    changed = setQueryParam("role", careerArea && targetRole ? targetRole : null) || changed;
    if (!changed) return;

    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  }, [careerArea, pathname, router, searchParams, targetRole]);

  const _currentRoles = careerArea ? (careerClusterRoles[careerArea] ?? []) : [];
  const hasSelectedCluster = Boolean(careerArea);
  const hasSelectedRole = Boolean(targetRole);
  const _canUploadCv = hasSelectedCluster && hasSelectedRole;
  const hasUploadedCv = Boolean(session.file);
  const _hasStartedAnalysis =
    session.uploadState === "processing" || session.uploadState === "uploading";

  const isProcessingState = (state: UploadState) =>
    state === "processing" || state === "uploading";

  const handleFileSelect = useCallback((file: File) => {
    fileRef.current = file;
    const fileUrl = URL.createObjectURL(file);
    const cvFile: CVFile = {
      file,
      url: fileUrl,
      name: file.name,
      size: file.size,
      type: file.type,
    };
    setSession((prev) => ({
      ...prev,
      file: cvFile,
      uploadState: "uploaded",
      error: null,
    }));
  }, []);

  const handleReset = useCallback(() => {
    if (analyzeAbortRef.current) {
      analyzeAbortRef.current.abort();
      analyzeAbortRef.current = null;
    }
    if (session.file?.url) {
      URL.revokeObjectURL(session.file.url);
    }
    fileRef.current = null;
    setSessionError(null);
    setSession({
      id: null,
      file: null,
      uploadState: "idle",
      analysisData: null,
      error: null,
      createdAt: null,
      completedAt: null,
    });
  }, [session.file?.url]);

  useEffect(() => {
    if (session.uploadState !== "completed" || !session.id) return;
    const classId = searchParams.get("classId") ?? searchParams.get("curriculumClassId");
    const lessonId = searchParams.get("fromLesson") ?? searchParams.get("curriculumLessonId");
    const returnTo = searchParams.get("returnTo");
    const qs = buildCurriculumCvParams({ classId, lessonId, returnTo }).toString();
    router.push(`/cv/${session.id}/results${qs ? `?${qs}` : ""}`);
  }, [router, searchParams, session.id, session.uploadState]);

  const handleSubmit = useCallback(async () => {
    if (!fileRef.current) return;

    setSession((prev) => ({ ...prev, uploadState: "processing", error: null }));

    try {
      const authSession = await getSession();
      if (!authSession?.jwt) throw new Error("Please log in to continue");

      const formData = new FormData();
      formData.append("file", fileRef.current);
      if (targetRole) formData.append("target_role", targetRole);
      if (careerArea) formData.append("target_focus", careerArea);

      const abortController = new AbortController();
      analyzeAbortRef.current = abortController;

      const response = await fetch("/api/cv/sessions", {
        method: "POST",
        body: formData,
        signal: abortController.signal,
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        const parsed = parseSessionError(response.status, errorBody);
        showSessionError(parsed);
        setSessionError(parsed);
        setSession((prev) => ({ ...prev, uploadState: "error", error: parsed.message }));
        return;
      }

      const createResponse = await response.json();
      if (!createResponse.success) throw new Error(createResponse.message || "Failed to create analysis");

      const sessionId = createResponse.session_id;
      const curriculumClassId = searchParams.get("classId") ?? searchParams.get("curriculumClassId");
      const curriculumLessonId = searchParams.get("fromLesson") ?? searchParams.get("curriculumLessonId");

      if (curriculumClassId && curriculumLessonId) {
        try {
          const toolSessionResponse = await fetch(
            `/api/curriculum/classes/${curriculumClassId}/lessons/${curriculumLessonId}/tool-session`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ toolType: "CV_ANALYSIS", sessionId, status: "LAUNCHED" }),
            },
          );
          if (!toolSessionResponse.ok) {
            const errorText = await toolSessionResponse.text();
            console.error("Failed to create curriculum CV tool session:", toolSessionResponse.status, errorText);
          }
        } catch (error) {
          console.error("Error creating curriculum CV tool session:", error);
        }
      }

      try {
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem(
            `cv-analysis-options:${sessionId}`,
            JSON.stringify({
              target_role: targetRole,
              target_focus: careerArea,
            }),
          );
        }
      } catch {}

      const qs = buildCurriculumCvParams({
        classId: curriculumClassId,
        lessonId: curriculumLessonId,
        returnTo: searchParams.get("returnTo"),
      }).toString();
      router.push(`/cv/${sessionId}/results${qs ? `?${qs}` : ""}`);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      const msg = error instanceof Error ? error.message : "Analysis failed";
      const fallback: SessionError = { kind: "generic", message: msg };
      showSessionError(fallback);
      setSessionError(fallback);
      setSession((prev) => ({ ...prev, uploadState: "error", error: msg }));
    }
  }, [careerArea, router, searchParams, targetRole]);

  useEffect(() => {
    if (launchMode !== "blank" || blankLaunchRef.current) return;

    async function launchBlankSession() {
      try {
        const response = await fetch("/api/cv/session/blank", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cluster: launchContext?.cluster ?? (careerArea || undefined),
            role: launchContext?.role ?? (targetRole || undefined),
            curriculumLessonId: launchLessonId ?? undefined,
          }),
        });

        const payload = (await response.json().catch(() => ({}))) as { session_id?: string; error?: string };
        if (!response.ok || !payload.session_id) {
          throw new Error(payload.error || "Failed to create blank CV session");
        }

        blankLaunchRef.current = true;

        if (launchClassId && launchLessonId) {
          try {
            const toolSessionResponse = await fetch(
              `/api/curriculum/classes/${launchClassId}/lessons/${launchLessonId}/tool-session`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ toolType: "CV_ANALYSIS", sessionId: payload.session_id, status: "LAUNCHED" }),
              },
            );
            if (!toolSessionResponse.ok) {
              console.error("Failed to create blank curriculum CV tool session:", toolSessionResponse.status);
            }
          } catch (error) {
            console.error("Error creating blank curriculum CV tool session:", error);
          }
        }

        const qs = buildCurriculumCvParams({
          classId: launchClassId,
          lessonId: launchLessonId,
          returnTo: searchParams.get("returnTo"),
        }).toString();
        router.push(`/cv/${payload.session_id}/builder${qs ? `?${qs}` : ""}`);
      } catch (error) {
        blankLaunchRef.current = false;
        setBlankLaunchError(error instanceof Error ? error.message : "Failed to open blank CV builder");
      }
    }

    void launchBlankSession();
  }, [careerArea, launchClassId, launchContext, launchLessonId, launchMode, router, searchParams, targetRole]);

  const progressValue = Math.max(8, Math.min(100, Math.round(session.analysisData?.progress?.progress ?? 55)));

  // Rotate analysis hints every 2 seconds while processing
  useEffect(() => {
    if (!isProcessingState(session.uploadState)) return;
    const id = setInterval(() => {
      setHintIndex((i) => (i + 1) % ANALYSIS_HINTS.length);
    }, 2000);
    return () => clearInterval(id);
  }, [session.uploadState]);

  const canGoNext = (() => {
    if (currentStep === 1) return hasUploadedCv;
    return hasSelectedCluster && hasSelectedRole;
  })();

  const goNext = () => {
    if (currentStep < 2) setCurrentStep((s) => (s + 1) as WizardStep);
  };
  const goBack = () => {
    if (currentStep > 1) setCurrentStep((s) => (s - 1) as WizardStep);
  };

  // ─── Error State ────────────────────────────────────────────────────

  if (session.uploadState === "error") {
    return (
      <div className="space-y-6">
        <CreditBanner />
        {sessionError?.kind === "usage_limit" ? (
          <div className="space-y-4">
            <SessionErrorDisplay error={sessionError} />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={handleReset}>Try again</Button>
            </div>
          </div>
        ) : (
          <div className={`rounded-xl ${wizardTokens.cardBorder} ${wizardTokens.cardBg} p-6`}>
            <div className="space-y-2">
              <p className={`text-lg font-semibold ${wizardTokens.textPrimary}`}>Something went wrong</p>
              <p className={`text-sm ${wizardTokens.textHint}`}>
                {session.error || "An unexpected error occurred during analysis."}
              </p>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={handleReset}>Try again</Button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─── Blank Launch State ──────────────────────────────────────────────

  if (launchMode === "blank") {
    return (
      <div className="space-y-6">
        <CreditBanner />
        <ReturnToLesson className="gap-2" />
        <div className={`rounded-xl ${wizardTokens.cardBorder} ${wizardTokens.cardBg} p-6`}>
          <div className="space-y-2">
            <p className={`text-lg font-semibold ${wizardTokens.textPrimary}`}>Opening CV Builder</p>
            <p className={`text-sm ${wizardTokens.textHint}`}>
              We&apos;re creating your lesson-linked blank CV workspace now.
            </p>
            {rubricFocus && (
              <p className={`text-sm ${wizardTokens.textHint}`}>Lesson focus: {rubricFocus}</p>
            )}
            {blankLaunchError && (
              <p className="text-sm text-destructive">{blankLaunchError}</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ─── Processing State (analysis step) ─────────────────────────────

  if (isProcessingState(session.uploadState)) {
    return (
      <div className="flex min-h-0 flex-col">
        <CreditBanner />
        <ReturnToLesson className="gap-2" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px] lg:items-start">
          <div className="flex flex-col gap-4">
            <WizardHeader stepNum={3} totalSteps={TOTAL_STEPS} title="Processing data" description="Live analysis — we're reading your CV, scoring each section, and stitching the scorecard as data lands." />
            <div className={`rounded-xl ${wizardTokens.cardBorder} ${wizardTokens.cardBg} p-5`}>
              <div className="flex items-center gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-(--color-blue-primary)" />
                <div className="space-y-1">
                  <p className={`text-sm font-semibold ${wizardTokens.textPrimary}`}>Analyzing...</p>
                  <p className={`text-xs ${wizardTokens.textHint}`}>{ANALYSIS_HINTS[hintIndex]}</p>
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-neutral-200">
                <div
                  className="h-full rounded-full bg-(--color-blue-primary) transition-all duration-300"
                  style={{ width: `${progressValue}%` }}
                />
              </div>
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={handleReset}
                  className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[13px] font-semibold ${wizardTokens.secondaryCta}`}
                >
                  Stop Analysis
                </button>
              </div>
            </div>
          </div>
          <div className="hidden flex-col gap-4 lg:sticky lg:top-6 lg:flex lg:self-start">
            <WizardSidebar steps={CV_STEPS} currentIndex={2} title="Analysis Steps" />
            <WizardSideCard title="What we analyze">
              <ul className={`m-0 list-disc pl-[18px] text-[12px] leading-relaxed ${wizardTokens.textHint}`}>
                <li>ATS compatibility & formatting</li>
                <li>Resume strength vs. target role</li>
                <li>Action verbs and impact</li>
                <li>Interview alignment (STAR-ready)</li>
                <li>Workplace communication tone</li>
              </ul>
            </WizardSideCard>
          </div>
        </div>
      </div>
    );
  }

  // ─── Main Wizard View ──────────────────────────────────────────────────

  const sidebarStepIndex = currentStep - 1;

  return (
    <div className="relative flex min-h-0 flex-col" data-tour="cv-header">
      <CreditBanner />
      <ReturnToLesson className="gap-2" />

      <WizardShell
        header={
          <WizardHeader
            stepNum={currentStep}
            totalSteps={TOTAL_STEPS}
            title={
              currentStep === 1
                ? "Drop your resume."
                : "What role are you targeting?"
            }
            description={
              currentStep === 1
                ? "We accept PDF files. Your resume is analyzed on our secure servers and never shared."
                : "We'll score your resume against the expectations of this specific role."
            }
          />
        }
        main={
          <div data-tour="cv-templates">
            {currentStep === 1 && (
              <Step1Upload
                file={session.file}
                onFileSelect={handleFileSelect}
                onRemove={handleReset}
                error={session.error}
                isUploading={false}
                formatFileSize={formatFileSize}
              />
            )}
            {currentStep === 2 && (
              <Step2TargetRole
                careerClusters={careerClusters}
                careerClusterRoles={careerClusterRoles}
                careerArea={careerArea}
                setCareerArea={(value) => setCareerArea(value)}
                targetRole={targetRole}
                setTargetRole={setTargetRole}
              />
            )}
          </div>
        }
        side={
          <>
            <WizardSidebar steps={CV_STEPS} currentIndex={sidebarStepIndex} title="Analysis Steps" />
            {currentStep === 1 && !hasUploadedCv && (
              <WizardSideCard title="What we analyze">
                <ul className={`m-0 list-disc pl-[18px] text-[12px] leading-relaxed ${wizardTokens.textHint}`}>
                  <li>ATS compatibility & formatting</li>
                  <li>Resume strength vs. target role</li>
                  <li>Action verbs and impact</li>
                  <li>Interview alignment (STAR-ready)</li>
                  <li>Workplace communication tone</li>
                </ul>
              </WizardSideCard>
            )}
            {currentStep === 2 && (
              <WizardSideCard title="Analyzing in…">
                <p className={`text-[12px] ${wizardTokens.textHint}`}>This takes about 15 seconds once you start.</p>
              </WizardSideCard>
            )}
            {hasUploadedCv && currentStep === 1 && (
              <WizardSideCard title="File uploaded">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-sm bg-green-100 text-green-600">
                    <Check className="h-4 w-4" />
                  </div>
                  <span className={`text-[13px] font-semibold ${wizardTokens.textPrimary}`}>{session.file?.name}</span>
                </div>
              </WizardSideCard>
            )}
            <WizardSideCard>
              <div className="flex items-center gap-2 text-green-600">
                <Shield className="h-4 w-4" />
                <span className="text-[12px] font-bold">Private & Secure</span>
              </div>
              <p className={`mt-1 text-[12px] ${wizardTokens.textHint}`}>Your resume is never shared and is deleted after analysis.</p>
            </WizardSideCard>
          </>
        }
        nav={
          <WizardNav
            canBack={currentStep > 1}
            onBack={goBack}
            nextLabel={
              currentStep === 1
                ? "Continue to Target Role"
                : "Run Analysis"
            }
            nextDisabled={!canGoNext}
            onNext={currentStep === 2 ? handleSubmit : goNext}
            isProcessing={false}
          />
        }
      />
      <ModuleTourWrapper moduleId="cv" enabled={true} />
    </div>
  );
}
