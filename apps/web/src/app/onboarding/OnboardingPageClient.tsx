"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ONBOARDING_STEPS } from "@/lib/onboarding/types";
import type { OnboardingInterests } from "@/lib/onboarding/types";
import {
  WelcomeStep,
  NameStep,
  JournalStep,
  SurveyStep,
  AssessmentStep,
  CareerExplorerStep,
  GoalBuilderStep,
  ToolLaunchersStep,
  ReadyStep,
} from "./OnboardingSteps";

// ─── Constants ─────────────────────────────────────────────────

const LS_KEY = "thorneai:onboarding:completed";

function setLocalFlag() {
  try {
    localStorage.setItem(LS_KEY, "true");
  } catch {
    // Storage might be blocked (incognito/iframe) — not fatal
  }
}

const EMPTY_INTERESTS: OnboardingInterests = {
  careerClusters: [],
  gradeLevel: null,
  priorExperience: null,
};

// ─── Props ─────────────────────────────────────────────────────

interface OnboardingPageClientProps {
  userName: string | null;
  careerCount: number;
  careerTitles: { title: string; cluster: string }[];
  clusterCount: number;
}

// ─── Component ─────────────────────────────────────────────────

export function OnboardingPageClient({
  userName,
  careerCount,
  careerTitles,
  clusterCount,
}: OnboardingPageClientProps) {
  const router = useRouter();
  const isMountedRef = useRef(true);

  const [stepIndex, setStepIndex] = useState(0);
  const [slideDir, setSlideDir] = useState<"forward" | "back">("forward");
  const [animKey, setAnimKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [interests, setInterests] = useState<OnboardingInterests>({
    ...EMPTY_INTERESTS,
    name: userName ?? undefined,
  });

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Exclude name step when user already has a name
  const activeSteps = useMemo(
    () => (userName ? ONBOARDING_STEPS.filter((s) => s.id !== "name") : ONBOARDING_STEPS),
    [userName],
  );

  const total = activeSteps.length;
  const currentStep = activeSteps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === total - 1;
  const progressPercent = Math.round(((stepIndex + 1) / total) * 100);

  // ── Navigation ─────────────────────────────────────────────

  const goNext = useCallback(() => {
    setSlideDir("forward");
    setAnimKey((k) => k + 1);
    setStepIndex((i) => Math.min(i + 1, total - 1));
  }, [total]);

  const goPrev = useCallback(() => {
    setSlideDir("back");
    setAnimKey((k) => k + 1);
    setStepIndex((i) => Math.max(i - 1, 0));
  }, []);

  // ── Complete / Skip ────────────────────────────────────────

  const finishOnboarding = useCallback(
    async (skipInterests = false) => {
      setIsSaving(true);
      try {
        const payload = skipInterests ? EMPTY_INTERESTS : interests;
        const res = await fetch("/api/onboarding/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ interests: payload }),
        });

        if (!res.ok) throw new Error("Failed to save onboarding");

        setLocalFlag();
        if (isMountedRef.current) router.push("/curriculum");
      } catch {
        toast.error("Couldn't save your preferences. Please try again.");
        if (isMountedRef.current) setIsSaving(false);
      }
    },
    [interests, router],
  );

  const handleSkip = useCallback(async () => {
    try {
      await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interests: EMPTY_INTERESTS }),
      });
    } catch {
      // non-fatal — proceed regardless
    }
    setLocalFlag();
    if (isMountedRef.current) router.push("/curriculum");
  }, [router]);

  const handleNextOrComplete = useCallback(() => {
    if (isLast) {
      void finishOnboarding();
    } else {
      goNext();
    }
  }, [isLast, finishOnboarding, goNext]);

  // ── Keyboard navigation ────────────────────────────────────

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "Enter") {
        if (
          document.activeElement?.tagName !== "TEXTAREA" &&
          document.activeElement?.tagName !== "INPUT" &&
          document.activeElement?.tagName !== "BUTTON"
        ) {
          handleNextOrComplete();
        }
      }
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "Escape") void handleSkip();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleNextOrComplete, goPrev, handleSkip]);

  // ── Step renderer ──────────────────────────────────────────

  const renderStep = () => {
    switch (currentStep?.id) {
      case "welcome":
        return <WelcomeStep />;
      case "name":
        return (
          <NameStep
            value={interests.name ?? ""}
            onChange={(name) => setInterests((i) => ({ ...i, name }))}
          />
        );
      case "journal":
        return <JournalStep />;
      case "survey":
        return (
          <SurveyStep
            interests={interests}
            onChange={setInterests}
            careerTitles={careerTitles}
          />
        );
      case "assessment":
        return <AssessmentStep />;
      case "career-explorer":
        return <CareerExplorerStep careerCount={careerCount} clusterCount={clusterCount} />;
      case "goal-builder":
        return <GoalBuilderStep />;
      case "tool-launchers":
        return <ToolLaunchersStep />;
      case "ready":
        return <ReadyStep name={interests.name ?? userName ?? undefined} />;
      default:
        return null;
    }
  };

  return (
    <>
      <style>{`
        @keyframes ob-slide-forward {
          from { opacity: 0; transform: translateX(24px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes ob-slide-back {
          from { opacity: 0; transform: translateX(-24px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        .ob-slide-forward { animation: ob-slide-forward 0.2s ease-out both; }
        .ob-slide-back    { animation: ob-slide-back    0.2s ease-out both; }
      `}</style>

      <div className="flex min-h-screen flex-col">
        {/* ── Header ────────────────────────────────────────── */}
        <header className="flex items-center justify-between border-b px-6 py-4">
          <Image
            src="/images/mythorneai-logo.png"
            alt="MyThorneAI"
            height={32}
            width={140}
            className="h-8 w-auto"
          />
          <div className="flex items-center gap-4">
            <span className="tabular-nums text-sm text-muted-foreground">
              {stepIndex + 1} / {total}
            </span>
            <Progress value={progressPercent} className="hidden h-1.5 w-32 sm:block" />
            <button
              onClick={handleSkip}
              className="text-sm text-muted-foreground underline-offset-2 hover:underline"
              aria-label="Skip onboarding"
            >
              Skip
            </button>
          </div>
        </header>

        {/* ── Step dots (mobile progress) ────────────────────── */}
        <div className="flex justify-center gap-1.5 pt-4 sm:hidden">
          {activeSteps.map((s, i) => (
            <div
              key={s.id}
              className={`h-1.5 w-1.5 rounded-full transition-colors ${
                i === stepIndex
                  ? "bg-primary"
                  : i < stepIndex
                    ? "bg-primary/40"
                    : "bg-muted-foreground/20"
              }`}
            />
          ))}
        </div>

        {/* ── Body ──────────────────────────────────────────── */}
        <main className="flex flex-1 flex-col lg:flex-row">
          {/* Left sidebar — step list (desktop only) */}
          <aside className="hidden w-56 shrink-0 border-r px-6 py-8 lg:flex lg:flex-col">
            <nav className="space-y-1">
              {activeSteps.map((s, i) => (
                <div
                  key={s.id}
                  className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors ${
                    i === stepIndex
                      ? "bg-primary/10 font-medium text-primary"
                      : i < stepIndex
                        ? "text-muted-foreground"
                        : "text-muted-foreground/50"
                  }`}
                >
                  <div
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                      i < stepIndex
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : i === stepIndex
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-muted-foreground/20"
                    }`}
                  >
                    {i < stepIndex ? "✓" : i + 1}
                  </div>
                  {s.label}
                </div>
              ))}
            </nav>
          </aside>

          {/* Step content */}
          <div className="flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
            <div
              key={animKey}
              className={
                slideDir === "forward" ? "ob-slide-forward w-full" : "ob-slide-back w-full"
              }
              style={{ display: "flex", justifyContent: "center" }}
            >
              {renderStep()}
            </div>
          </div>
        </main>

        {/* ── Footer ────────────────────────────────────────── */}
        <footer className="flex items-center justify-between border-t px-6 py-4">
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
            className="min-w-[7rem] gap-1.5"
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
        </footer>
      </div>
    </>
  );
}
