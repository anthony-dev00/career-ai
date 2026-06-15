"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import {
  Button as InstUIButton,
  ProgressBar,
  ScreenReaderContent,
} from "@instructure/ui";
import { Choice, ChoiceOption } from "./Choice";
import type { SceneScoreDescriptor } from "@/components/simulation/state/SimulationProvider";
import { useReward } from "react-rewards";
import type { ChoiceScoreResponse } from "@/lib/scoring/client";

export interface StageConfig {
  id: string;
  question: string;
  options: ChoiceOption[];
  mode?: "single" | "multi";
  allowUnsure?: boolean;
  initialSelectedOptionIds?: string[];
  correctOptionIds?: string[];
}

export interface ChoiceSceneProps {
  stages: StageConfig[];
  containerClassName?: string;
  progressContainerClassName?: string;
  stageAreaClassName?: string;
  labels?: {
    progressText?: (current: number, total: number) => string;
    percentageText?: (current: number, total: number) => string;
    previous?: string;
    next?: string;
    complete?: string;
  };
  helpTip?: string;
  onSubmit?: (responses: Record<string, string[]>) => void;
  onComplete?: (responses: Record<string, string[]>) => Promise<void> | void;
  onScoreRequest?: () => Promise<ChoiceScoreResponse | void> | void;
  onStageChange?: (stageIndex: number) => void;
  onStageCommit?: (
    stageId: string,
    selectedOptionIds: string[],
    options?: { completed?: boolean },
  ) => Promise<void> | void;
  nextScenePath?: string;
  score?: SceneScoreDescriptor;
  scoreResult?: ChoiceScoreResponse | null;
  initiallyCompleted?: boolean;
  initialStageOutcomes?: ChoiceStageResult[] | null;
  "data-id"?: string;
}

export interface ChoiceStageResult {
  stageId: string;
  correctOptions: string[];
  selectedOptionIds: string[];
  isCorrect: boolean;
  correctOptionDetails?: Array<{ id: string; label: string }>;
}

const defaultSubmit = (_payload: Record<string, string[]>) => {
};

const defaultLabels = {
  progressText: (current: number, total: number) =>
    `Step ${current} of ${total}`,
  percentageText: (current: number, total: number) =>
    `${Math.round((current / total) * 100)}%`,
  previous: "Previous",
  next: "Next",
  complete: "Complete",
};

export const ChoiceScene: React.FC<ChoiceSceneProps> = ({
  stages,
  containerClassName = "flex h-full min-h-0 w-full flex-col bg-slate-50/50",
  progressContainerClassName = "w-full border-t border-slate-200 bg-white px-6 py-4 shrink-0",
  stageAreaClassName = "flex flex-1 min-h-0 items-stretch justify-center overflow-hidden px-4 py-8",
  labels,
  helpTip: _helpTip = "",
  onSubmit,
  onComplete,
  onScoreRequest,
  onStageChange,
  onStageCommit,
  score,
  scoreResult = null,
  initiallyCompleted = false,
  initialStageOutcomes = null,
  "data-id": dataId,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [currentStage, setCurrentStage] = useState(0);
  const [responses, setResponses] = useState<Record<string, string[]>>({});
  const [direction, setDirection] = useState(1);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasTriggeredCompletion, setHasTriggeredCompletion] =
    useState(initiallyCompleted);
  const [pendingCompletion, setPendingCompletion] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [scoreLoading, setScoreLoading] = useState(false);
  const selectionsLocked = pendingCompletion;

  useEffect(() => {
    if (scoreResult) {
      setScoreError(null);
    }
  }, [scoreResult]);
  const submitHandler = onSubmit ?? defaultSubmit;
  void _helpTip;
  const mergedLabels = useMemo(
    () => ({
      ...defaultLabels,
      ...labels,
    }),
    [labels],
  );
  const stageProgressLabel = useMemo(
    () => mergedLabels.progressText(currentStage + 1, stages.length),
    [currentStage, mergedLabels, stages.length],
  );
  const defaultResponses = useMemo(() => {
    const initial: Record<string, string[]> = {};
    stages.forEach((stage) => {
      if (stage.initialSelectedOptionIds?.length) {
        initial[stage.id] = [...stage.initialSelectedOptionIds];
      }
    });
    return initial;
  }, [stages]);
  const persistedOutcomeBreakdown = useMemo(() => {
    if (!initialStageOutcomes || initialStageOutcomes.length === 0) {
      return null;
    }
    return {
      correctStages: initialStageOutcomes.filter((stage) => stage.isCorrect)
        .length,
      totalStages: initialStageOutcomes.length,
      stages: initialStageOutcomes,
    } satisfies {
      correctStages?: number;
      totalStages?: number;
      stages?: ChoiceStageResult[];
    };
  }, [initialStageOutcomes]);
  const choiceBreakdown = useMemo(() => {
    if (scoreResult) {
      // Only include stages the user actually answered — never reveal
      // correct options for stages the user hasn't interacted with yet.
      const answeredStages = scoreResult.stages
        .filter((stage) => stage.selectedOptionIds?.length > 0)
        .map((stage) => ({
          stageId: stage.stageId,
          correctOptions: stage.correctOptions,
          selectedOptionIds: stage.selectedOptionIds,
          isCorrect: stage.correct,
          correctOptionDetails: stage.correctOptionDetails,
        }));
      return {
        correctStages: answeredStages.filter((s) => s.isCorrect).length,
        totalStages: answeredStages.length,
        stages: answeredStages,
      } satisfies {
        correctStages?: number;
        totalStages?: number;
        stages?: ChoiceStageResult[];
      };
    }

    if (!score || score.status !== "completed") {
      return persistedOutcomeBreakdown;
    }
    const breakdown = score.breakdown as {
      type?: string;
      correctStages?: number;
      totalStages?: number;
      stages?: Array<
        ChoiceStageResult & {
          correctOptionDetails?: Array<{ id: string; label: string }>;
        }
      >;
    } | null;
    if (!breakdown || breakdown.type !== "choice") {
      return persistedOutcomeBreakdown;
    }
    // Same filter — only include stages the user actually answered
    if (breakdown.stages) {
      return {
        ...breakdown,
        stages: breakdown.stages.filter((s) => s.selectedOptionIds?.length > 0),
      };
    }
    return breakdown;
  }, [persistedOutcomeBreakdown, score, scoreResult]);
  const stageOutcomeMap = useMemo(() => {
    if (!choiceBreakdown?.stages) {
      return null;
    }
    const map = new Map<string, ChoiceStageResult>();
    choiceBreakdown.stages.forEach((stage) => {
      map.set(stage.stageId, stage);
    });
    return map;
  }, [choiceBreakdown]);
  const stageSignature = useMemo(
    () => stages.map((stage) => stage.id).join("|"),
    [stages],
  );
  const baseStageLocks = useMemo(() => {
    const locks: Record<string, boolean> = {};
    stages.forEach((stage) => {
      const initialSelections = stage.initialSelectedOptionIds ?? [];
      const outcomeSelections =
        stageOutcomeMap?.get(stage.id)?.selectedOptionIds ?? [];
      locks[stage.id] =
        (initialSelections?.length ?? 0) > 0 ||
        (outcomeSelections?.length ?? 0) > 0;
    });
    return locks;
  }, [stageOutcomeMap, stages]);
  const [stageLocks, setStageLocks] = useState<Record<string, boolean>>(() => ({
    ...baseStageLocks,
  }));
  useEffect(() => {
    setStageLocks((prev) => {
      const next: Record<string, boolean> = {};
      stages.forEach((stage) => {
        const baseLocked = baseStageLocks[stage.id] ?? false;
        const prevLocked = prev[stage.id] ?? false;
        next[stage.id] = Boolean(baseLocked || prevLocked);
      });
      return next;
    });
  }, [baseStageLocks, stages]);
  const confettiAnchorId = useMemo(() => {
    const sanitized = (dataId ?? "choice").replace(/[^a-zA-Z0-9_-]/g, "-");
    return `choice-confetti-${sanitized}`;
  }, [dataId]);
  const { reward: triggerChoiceConfetti } = useReward(
    confettiAnchorId,
    "confetti",
    {
      angle: 270,
      spread: 180,
      startVelocity: 45,
      decay: 0.91,
      elementCount: 60,
      lifetime: 300,
    },
  );
  const hasTriggeredConfettiRef = useRef(false);
  useEffect(() => {
    hasTriggeredConfettiRef.current = false;
  }, [stageSignature]);

  const commitStageProgress = useCallback(
    async (stageId: string, selectedIds: string[], markComplete = false) => {
      if (!onStageCommit) {
        return;
      }
      await onStageCommit(stageId, selectedIds, {
        completed: markComplete,
      });
    },
    [onStageCommit],
  );

  const handleAdvanceStage = useCallback(
    async (direction: 1 | -1) => {
      if (stages.length === 0) {
        return;
      }
      setSaveError(null);
      if (direction === 1 && !selectionsLocked && onStageCommit) {
        const currentStageConfig = stages[currentStage];
        const selectedIds = responses[currentStageConfig.id] ?? [];
        if (selectedIds.length) {
          try {
            await commitStageProgress(currentStageConfig.id, selectedIds);
          } catch (error) {
            setSaveError(
              error instanceof Error
                ? error.message
                : "We couldn't save that selection. Try again.",
            );
            return;
          }
        }
      }

      let nextIndex = currentStage + direction;
      if (nextIndex < 0) {
        nextIndex =
          ((nextIndex % stages.length) + stages.length) % stages.length;
      } else if (nextIndex >= stages.length) {
        nextIndex = nextIndex % stages.length;
      }

      setDirection(direction);
      setCurrentStage(nextIndex);
      onStageChange?.(nextIndex);
    },
    [
      commitStageProgress,
      currentStage,
      onStageChange,
      onStageCommit,
      responses,
      selectionsLocked,
      stages,
    ],
  );

  const handleSelect = useCallback(
    (stageId: string, selectedIds: string[]) => {
      if (selectionsLocked || stageLocks[stageId]) {
        return;
      }
      setSaveError(null);
      const nextResponses = { ...responses };
      if (selectedIds.length > 0) {
        nextResponses[stageId] = [...selectedIds];
      } else {
        delete nextResponses[stageId];
      }
      setResponses(nextResponses);
      if (selectedIds.length > 0) {
        setStageLocks((prev) => {
          if (prev[stageId]) {
            return prev;
          }
          return {
            ...prev,
            [stageId]: true,
          };
        });
      }

      const answeredAfterSelection = stages.every(
        (stage) => (nextResponses[stage.id]?.length ?? 0) > 0,
      );
      const shouldCompleteScene =
        answeredAfterSelection && !hasTriggeredCompletion && !pendingCompletion;

      if (!onStageCommit) {
        if (shouldCompleteScene) {
          setHasTriggeredCompletion(true);
          submitHandler(nextResponses);
          if (onComplete) {
            void onComplete(nextResponses);
          }
        }
        return;
      }

      void (async () => {
        try {
          if (shouldCompleteScene) {
            setPendingCompletion(true);
          }
          await commitStageProgress(stageId, selectedIds, shouldCompleteScene);
          if (selectedIds.length && onScoreRequest) {
            setScoreError(null);
            setScoreLoading(true);
            hasTriggeredConfettiRef.current = false;
            try {
              await onScoreRequest();
            } catch (error) {
              setScoreError(
                error instanceof Error
                  ? error.message
                  : "We couldn't score that choice.",
              );
            } finally {
              setScoreLoading(false);
            }
          }
          if (shouldCompleteScene) {
            setHasTriggeredCompletion(true);
            submitHandler(nextResponses);
            if (onComplete) {
              await onComplete(nextResponses);
            }
          }
        } catch (error) {
          setSaveError(
            error instanceof Error
              ? error.message
              : "We couldn't save that selection. Try again.",
          );
        } finally {
          if (shouldCompleteScene) {
            setPendingCompletion(false);
          }
        }
      })();
    },
    [
      commitStageProgress,
      hasTriggeredCompletion,
      onComplete,
      onScoreRequest,
      onStageCommit,
      pendingCompletion,
      responses,
      selectionsLocked,
      stageLocks,
      stages,
      submitHandler,
    ],
  );
  const currentStageConfig = stages[currentStage];
  const currentStageOutcome =
    stageOutcomeMap?.get(currentStageConfig.id) ?? null;
  // Only show green/red evaluation state when we have real scoring data
  // (correctOptions populated). Persisted outcomes from SSR only carry
  // selectedOptionIds to restore selections — no answer reveal.
  const stageEvaluation = useMemo(() => {
    if (!currentStageOutcome) {
      return null;
    }
    // No correctOptions means this is just a selection restore, not a scored result
    if (!currentStageOutcome.correctOptions?.length) {
      return null;
    }
    return currentStageOutcome;
  }, [currentStageOutcome]);

  // Fire confetti exactly once when the score API returns and the current stage is correct
  useEffect(() => {
    if (!stageEvaluation) {
      return;
    }
    if (!stageEvaluation.isCorrect) {
      return;
    }
    if (hasTriggeredConfettiRef.current) {
      return;
    }
    hasTriggeredConfettiRef.current = true;
    // Honor prefers-reduced-motion — skip celebration animation entirely.
    if (prefersReducedMotion) {
      return;
    }
    triggerChoiceConfetti();
  }, [stageEvaluation, triggerChoiceConfetti, prefersReducedMotion]);

  const stageLocked = stageLocks[currentStageConfig.id] ?? false;
  const scoreFailed = Boolean(scoreError) || score?.status === "failed";
  const awaitingScore = scoreLoading;
  const speak = useCallback((message: string) => {
    if (typeof window === "undefined" || !message) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(message));
  }, []);
  const variants = {
    enter: (direction: number) => ({
      x: direction > 0 ? 20 : -20,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (direction: number) => ({
      x: direction < 0 ? 20 : -20,
      opacity: 0,
    }),
  };

  useEffect(() => {
    setResponses(defaultResponses);
  }, [defaultResponses]);
  useEffect(() => {
    if (!stageOutcomeMap?.size) {
      return;
    }
    setResponses((prev) => {
      let mutated = false;
      const next = { ...prev };
      stageOutcomeMap.forEach((outcome, stageId) => {
        const selections = outcome.selectedOptionIds ?? [];
        if (!selections.length) {
          return;
        }
        if (next[stageId]?.length) {
          return;
        }
        next[stageId] = [...selections];
        mutated = true;
      });
      return mutated ? next : prev;
    });
  }, [stageOutcomeMap]);

  useEffect(() => {
    setCurrentStage(0);
    setDirection(1);
    setSaveError(null);
    setHasTriggeredCompletion(initiallyCompleted);
    setPendingCompletion(false);
  }, [initiallyCompleted, stageSignature]);

  const stageCard = (
    <div className="mx-auto relative flex h-full max-h-full w-full max-w-3xl flex-col items-center gap-4">
      {/* Step indicator — a tiny round chip in the top-right corner so it
          doesn't eat scene real estate. Includes a screen-reader-only
          ProgressBar for assistive tech parity. */}
      <div
        className="absolute right-2 top-2 z-10 flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1 shadow-sm backdrop-blur"
        aria-hidden
      >
        <span className="text-[11px] font-semibold tabular-nums text-[#0056D2]">
          {currentStage + 1}
        </span>
        <span className="text-[11px] text-slate-400">/</span>
        <span className="text-[11px] font-semibold tabular-nums text-slate-500">
          {stages.length}
        </span>
      </div>
      <ScreenReaderContent>
        <ProgressBar
          screenReaderLabel={`Step ${currentStage + 1} of ${stages.length}`}
          valueNow={currentStage + 1}
          valueMax={stages.length}
          size="x-small"
          meterColor="brand"
        />
        <span>{stageProgressLabel}</span>
      </ScreenReaderContent>
      <div className="w-full flex-1 min-h-0 overflow-y-auto pr-2">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={currentStage}
            custom={direction}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{
              x: { type: "spring", stiffness: 300, damping: 30 },
              opacity: { duration: 0.2 },
            }}
          >
            <Choice
              question={currentStageConfig.question}
              options={currentStageConfig.options}
              mode={currentStageConfig.mode}
              allowUnsure={currentStageConfig.allowUnsure}
              selectedIds={responses[currentStageConfig.id] || []}
              onSelect={(selectedIds) =>
                handleSelect(currentStageConfig.id, selectedIds)
              }
              onSpeak={speak}
              locked={selectionsLocked || stageLocked}
              evaluation={stageEvaluation}
            />
          </motion.div>
        </AnimatePresence>
        {saveError ? (
          <p className="mt-4 text-center text-sm text-red-600 shrink-0">
            {saveError}
          </p>
        ) : null}
      </div>

      <div className="flex w-full items-center justify-between pt-4 px-2 shrink-0 pb-2">
        {currentStage > 0 ? (
          <StageNavButton
            direction="previous"
            disabled={false}
            onClick={() => void handleAdvanceStage(-1)}
          />
        ) : (
          <div />
        )}
        {currentStage < stages.length - 1 ? (
          <StageNavButton
            direction="next"
            disabled={false}
            onClick={() => void handleAdvanceStage(1)}
            primary
          />
        ) : (
          <div />
        )}
      </div>
    </div>
  );

  return (
    <div data-id={dataId} className={containerClassName}>
      {/* Stage Content */}
      <div className={`${stageAreaClassName} relative`}>
        <span
          id={confettiAnchorId}
          className="pointer-events-none fixed left-1/2 top-6 z-50 block h-2 w-2 -translate-x-1/2"
          aria-hidden="true"
        />
        <div className="w-full h-full px-4">{stageCard}</div>
      </div>
      <div className={progressContainerClassName}>
        <div className="space-y-4">
          {awaitingScore ? (
            <div className="flex items-center justify-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              Scoring your answers…
            </div>
          ) : null}
          {scoreFailed ? (
            <p className="text-center text-sm text-rose-600">
              {scoreError ??
                score?.error ??
                score?.message ??
                "We couldn't score this scene. Please try again later."}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
};

function StageNavButton({
  direction,
  disabled,
  onClick,
  primary = false,
}: {
  direction: "previous" | "next";
  disabled: boolean;
  onClick: () => void;
  className?: string;
  primary?: boolean;
}) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  const label =
    direction === "previous" ? "Previous Question" : "Next Question";
  // Use InstUI Button so the icon + label inherits canvas typography, focus
  // ring, and spacing. The previous bespoke <button> stacked the icon and
  // label with custom gap/padding that broke alignment on different label
  // lengths.
  return (
    <InstUIButton
      color={primary ? "primary" : "secondary"}
      onClick={onClick}
      interaction={disabled ? "disabled" : "enabled"}
      renderIcon={
        direction === "previous" ? (
          <Icon className="size-4" aria-hidden />
        ) : undefined
      }
    >
      <span className="inline-flex items-center gap-2">
        {label}
        {direction === "next" ? (
          <Icon className="size-4" aria-hidden />
        ) : null}
      </span>
    </InstUIButton>
  );
}
