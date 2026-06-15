"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { OnboardingSpotlight } from "./OnboardingSpotlight";
import {
  WelcomeStep,
  JournalStep,
  SurveyStep,
  AssessmentStep,
  CareerExplorerStep,
  GoalBuilderStep,
  ToolLaunchersStep,
  ReadyStep,
} from "./steps/OnboardingStepContent";
import { ONBOARDING_STEPS } from "@/lib/onboarding/types";
import type { OnboardingInterests } from "@/lib/onboarding/types";

// ─── Constants ────────────────────────────────────────────────

const EMPTY_INTERESTS: OnboardingInterests = {
  careerClusters: [],
  gradeLevel: null,
  priorExperience: null,
};

// ─── Step count ───────────────────────────────────────────────

const TOTAL = ONBOARDING_STEPS.length;

// ─── Props ────────────────────────────────────────────────────

interface CurriculumOnboardingProps {
  /** Server-side resolved: whether the student has already completed onboarding */
  initialCompleted: boolean;
}

// ─── Component ────────────────────────────────────────────────

export function CurriculumOnboarding({ initialCompleted }: CurriculumOnboardingProps) {
  // Sole source of truth is the server-resolved UserProfile.onboardingCompleted flag.
  // Gate rendering on `mounted` so the first client render matches the server
  // output (nothing), avoiding hydration mismatches.
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  // "forward" | "back" drives the CSS slide direction
  const [slideDir, setSlideDir] = useState<"forward" | "back">("forward");
  // Toggled on each step change to re-trigger the CSS animation
  const [animKey, setAnimKey] = useState(0);
  const [interests, setInterests] = useState<OnboardingInterests>(EMPTY_INTERESTS);
  const [isSaving, setIsSaving] = useState(false);
  const isMountedRef = useRef(true);
  // Mirrors `isSaving` synchronously so rapid user events (Esc mashing,
  // double-clicks on backdrop/X) can't enqueue concurrent POSTs while a
  // request is in flight. A ref also keeps `handleSkip`/`handleComplete`
  // stable so the keydown effect doesn't re-register on every save tick.
  const savingRef = useRef(false);

  useEffect(() => {
    setMounted(true);
    if (!initialCompleted) {
      setVisible(true);
    }
  }, [initialCompleted]);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const currentStep = ONBOARDING_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOTAL - 1;

  const progressPercent = Math.round(((stepIndex + 1) / TOTAL) * 100);

  // ── Navigation ──────────────────────────────────────────────

  const goNext = useCallback(() => {
    setSlideDir("forward");
    setAnimKey((k) => k + 1);
    setStepIndex((i) => Math.min(i + 1, TOTAL - 1));
  }, []);

  const goPrev = useCallback(() => {
    setSlideDir("back");
    setAnimKey((k) => k + 1);
    setStepIndex((i) => Math.max(i - 1, 0));
  }, []);

  // ── Complete / Skip ─────────────────────────────────────────

  const handleComplete = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const res = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interests }),
      });

      if (!res.ok) throw new Error("Failed to save onboarding");

      if (isMountedRef.current) setVisible(false);
    } catch {
      toast.error("Couldn't save your preferences. Please try again.");
    } finally {
      savingRef.current = false;
      if (isMountedRef.current) setIsSaving(false);
    }
  }, [interests]);

  const handleSkip = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const res = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interests: EMPTY_INTERESTS }),
      });

      if (!res.ok) throw new Error("Failed to save onboarding");

      if (isMountedRef.current) setVisible(false);
    } catch {
      toast.error("Couldn't skip onboarding. Please try again.");
    } finally {
      savingRef.current = false;
      if (isMountedRef.current) setIsSaving(false);
    }
  }, []);

  const handleNextOrComplete = useCallback(() => {
    if (isLast) {
      void handleComplete();
    } else {
      goNext();
    }
  }, [isLast, handleComplete, goNext]);

  // ── Keyboard navigation ──────────────────────────────────────

  useEffect(() => {
    if (!visible) return;

    const handler = (e: KeyboardEvent) => {
      if (isSaving) return;
      if (e.key === "ArrowRight" || e.key === "Enter") handleNextOrComplete();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "Escape") void handleSkip();
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [visible, isSaving, handleNextOrComplete, goPrev, handleSkip]);
  
  if (!mounted || !visible) return null;

  // ── Render step content ──────────────────────────────────────

  const renderStep = () => {
    switch (currentStep.id) {
      case "welcome":
        return <WelcomeStep />;
      case "journal":
        return <JournalStep />;
      case "survey":
        return <SurveyStep interests={interests} onChange={setInterests} />;
      case "assessment":
        return <AssessmentStep />;
      case "career-explorer":
        return <CareerExplorerStep />;
      case "goal-builder":
        return <GoalBuilderStep />;
      case "tool-launchers":
        return <ToolLaunchersStep />;
      case "ready":
        return <ReadyStep />;
      default:
        return null;
    }
  };

  return (
    <>
      {/* Inline keyframes for step slide animation */}
      <style>{`
        @keyframes onboarding-slide-forward {
          from { opacity: 0; transform: translateX(32px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes onboarding-slide-back {
          from { opacity: 0; transform: translateX(-32px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        .onboarding-slide-forward {
          animation: onboarding-slide-forward 0.2s ease-out both;
        }
        .onboarding-slide-back {
          animation: onboarding-slide-back 0.2s ease-out both;
        }
      `}</style>

      {/* Spotlight overlay (only for steps that have a target) */}
      {currentStep.hasSpotlight && currentStep.spotlightTarget && (
        <OnboardingSpotlight
          target={currentStep.spotlightTarget}
          onOverlayClick={handleNextOrComplete}
        />
      )}

      {/* Backdrop for non-spotlight steps */}
      {!currentStep.hasSpotlight && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm"
          style={{ zIndex: 49 }}
          onClick={isSaving ? undefined : () => void handleSkip()}
          aria-hidden="true"
        />
      )}

      {/* Modal card */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Onboarding step ${stepIndex + 1} of ${TOTAL}: ${currentStep.label}`}
        className="fixed inset-x-4 top-1/2 mx-auto max-w-lg -translate-y-1/2 rounded-2xl border bg-background shadow-2xl"
        style={{ zIndex: 51 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="tabular-nums text-xs font-medium text-muted-foreground">
              {stepIndex + 1} / {TOTAL}
            </span>
            <Progress value={progressPercent} className="h-1.5 w-24 shrink-0" />
          </div>

          <div className="flex items-center gap-1">
            {/* Step dot pills */}
            <div className="hidden gap-1 sm:flex">
              {ONBOARDING_STEPS.map((s, i) => (
                <div
                  key={s.id}
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    i === stepIndex
                      ? "bg-primary"
                      : i < stepIndex
                        ? "bg-primary/40"
                        : "bg-muted-foreground/20"
                  }`}
                  title={s.label}
                />
              ))}
            </div>

            <Button
              variant="ghost"
              size="icon"
              className="ml-2 h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => void handleSkip()}
              disabled={isSaving}
              aria-label="Skip onboarding tour"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Step body — key + className drive the CSS slide animation */}
        <div className="overflow-hidden px-6 py-6">
          <div
            key={animKey}
            className={
              slideDir === "forward"
                ? "onboarding-slide-forward"
                : "onboarding-slide-back"
            }
          >
            {renderStep()}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t px-5 py-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={goPrev}
            disabled={isFirst}
            className="gap-1.5"
            aria-label="Previous step"
          >
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>

          <Button
            size="sm"
            onClick={handleNextOrComplete}
            disabled={isSaving}
            className="min-w-[5rem] gap-1.5"
          >
            {isSaving ? (
              "Saving…"
            ) : isLast ? (
              "Get started"
            ) : (
              <>
                Next
                <ChevronRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </>
  );
}
