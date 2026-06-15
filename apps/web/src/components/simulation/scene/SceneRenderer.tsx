"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import Markdoc from "@markdoc/markdoc";
import { PanelRightClose, PanelRightOpen } from "lucide-react";
import {
  useSimulation,
  type SceneScoreDescriptor,
} from "@/components/simulation/state/SimulationProvider";
import { descriptionMarkdocComponents } from "@/components/markdoc/DescriptionComponents";
import { descriptionMarkdocConfig } from "@/lib/markdoc/description-config";
import { normalizeDescriptionMarkdown } from "@/lib/markdoc/normalize";
import {
  ChoiceSceneContentSchema,
  ClassifySceneContentSchema,
  InteractionSceneContentSchema,
  type ChoiceSceneContent,
  type ClassifySceneContent,
  type InteractionSceneContent,
} from "@/types/simulations/tasks";
import type {
  StageConfig,
  ChoiceStageResult,
} from "@/components/simulation/scenes/ChoiceScene";
import type { ChoiceOption } from "@/components/simulation/scenes/ChoiceScene/Choice";
import type {
  Bin as ClassifyBin,
  Item as ClassifyItem,
} from "@/components/simulation/scenes/ClassifyScene/types";
import type { InteractionSceneProps } from "@/components/simulation/scenes/InteractionScene";
import type {
  SimulationSceneState,
  SimulationTaskState,
} from "@/types/simulations/session";
import {
  requestSceneScore,
  type ChoiceScoreResponse,
  type ClassifyScoreResponse,
} from "@/lib/scoring/client";

const ChoiceScene = dynamic(
  () =>
    import("@/components/simulation/scenes/ChoiceScene").then(
      (mod) => mod.ChoiceScene,
    ),
  { ssr: false },
);

const ClassifyScene = dynamic(
  () =>
    import("@/components/simulation/scenes/ClassifyScene").then(
      (mod) => mod.ClassifyScene,
    ),
  { ssr: false },
);

const InteractionScene = dynamic(
  () =>
    import("@/components/simulation/scenes/InteractionScene").then(
      (mod) => mod.InteractionScene,
    ),
  { ssr: false },
);

const DescriptionScene = dynamic(
  () =>
    import("@/components/simulation/scenes/DescriptionScene").then(
      (mod) => mod.DescriptionScene,
    ),
  { ssr: false },
);

type DescriptionContext = {
  sceneId: string;
  title?: string | null;
  markdown: string;
};

function resolveDescriptionContext(
  tasks: SimulationTaskState[],
  taskId: string,
  sceneId?: string,
): DescriptionContext | null {
  const task = tasks.find((entry) => entry.id === taskId);
  if (!task) {
    return null;
  }

  const orderedScenes = [...task.scenes].sort((a, b) => {
    const aTime = new Date(a.createdAt).getTime();
    const bTime = new Date(b.createdAt).getTime();
    return aTime - bTime;
  });

  let descriptionScene = null as SimulationSceneState | null;

  if (sceneId) {
    const currentIndex = orderedScenes.findIndex(
      (entry) => entry.id === sceneId,
    );
    if (currentIndex > 0) {
      for (let idx = currentIndex - 1; idx >= 0; idx -= 1) {
        const candidate = orderedScenes[idx];
        if (
          candidate.type === "DESCRIPTION" &&
          candidate.descriptionDocument?.markdown
        ) {
          descriptionScene = candidate;
          break;
        }
      }
    }
  }

  if (!descriptionScene) {
    descriptionScene =
      orderedScenes.find(
        (entry) =>
          entry.type === "DESCRIPTION" && entry.descriptionDocument?.markdown,
      ) ?? null;
  }

  if (!descriptionScene?.descriptionDocument?.markdown) {
    return null;
  }

  return {
    sceneId: descriptionScene.id,
    title: descriptionScene.title,
    markdown: descriptionScene.descriptionDocument.markdown,
  };
}

export function SimulationSceneRenderer({
  scene,
  nextScenePath,
}: {
  scene: SimulationSceneState;
  nextScenePath?: string;
}) {
  const {
    applyChoiceSelections,
    applyClassifyPlacements,
    markSceneProgress,
    enableScoringStream,
    scoring,
    mode,
  } = useSimulation();
  const isReadOnly = mode === "readonly";

  const persistChoiceStage = useCallback(
    async (
      stageId: string,
      selectedOptionIds: string[],
      options?: { completed?: boolean },
    ) => {
      if (scene.type !== "CHOICE") {
        return;
      }
      if (isReadOnly) {
        applyChoiceSelections(scene.id, stageId, selectedOptionIds, {
          completed: options?.completed ?? false,
        });
        return;
      }

      try {
        const response = await fetch(
          "/api/simulations/scenes/choice/progress",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              sceneId: scene.id,
              stageId,
              selectedOptionIds,
              completed: options?.completed ?? false,
            }),
          },
        );

        let parsed: unknown = null;
        try {
          parsed = await response.json();
        } catch {
          parsed = null;
        }

        if (!response.ok) {
          let message = "We couldn't save your choice.";
          if (
            parsed &&
            typeof parsed === "object" &&
            parsed !== null &&
            "error" in parsed &&
            typeof (parsed as { error?: string }).error === "string"
          ) {
            message = (parsed as { error?: string }).error as string;
          }
          throw new Error(message);
        }

        const payload = (parsed ?? {}) as {
          data?: { stageId?: string; selectedOptionIds?: string[] };
        };
        const payloadData = payload.data;
        const resolvedStageId =
          payloadData && typeof payloadData.stageId === "string"
            ? payloadData.stageId
            : stageId;
        const serverSelections = payloadData?.selectedOptionIds;
        const resolvedSelections =
          Array.isArray(serverSelections) &&
          serverSelections.every((value) => typeof value === "string")
            ? (serverSelections as string[])
            : selectedOptionIds;

        applyChoiceSelections(scene.id, resolvedStageId, resolvedSelections, {
          completed: options?.completed ?? false,
        });
      } catch (error) {
        if (error instanceof Error) {
          throw new Error(error.message || "We couldn't save your choice.");
        }
        throw new Error("We couldn't save your choice.");
      }
    },
    [applyChoiceSelections, scene.id, scene.type, isReadOnly],
  );

  const persistClassifyState = useCallback(
    async (
      items: ClassifyItem[],
      options?: {
        completed?: boolean;
        previousPlacements?: Record<string, string | null>;
      },
    ) => {
      if (scene.type !== "CLASSIFY") {
        return;
      }
      if (isReadOnly) {
        const placementsRecord = Object.fromEntries(
          items.map((item) => [item.id, item.binId ?? null]),
        ) as Record<string, string | null>;
        applyClassifyPlacements(scene.id, placementsRecord, {
          completed: options?.completed ?? false,
        });
        return;
      }

      const placementsRecord = Object.fromEntries(
        items.map((item) => [item.id, item.binId ?? null]),
      ) as Record<string, string | null>;

      try {
        const response = await fetch(
          "/api/simulations/scenes/classify/progress",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              sceneId: scene.id,
              placements: items.map((item) => ({
                itemId: item.id,
                binId: item.binId ?? null,
              })),
              previousPlacements: options?.previousPlacements ?? null,
              completed: options?.completed ?? false,
            }),
          },
        );

        let payload: {
          error?: string;
          placements?: Record<string, string | null>;
          data?: {
            placements?: Record<string, string | null>;
          };
        } | null = null;
        try {
          payload = (await response.json()) as {
            error?: string;
            placements?: Record<string, string | null>;
          };
        } catch {
          payload = null;
        }

        if (!response.ok) {
          return;
        }

        const serverPlacements =
          payload?.placements ?? payload?.data?.placements ?? null;
        const resolvedPlacements = serverPlacements ?? placementsRecord;

        applyClassifyPlacements(scene.id, resolvedPlacements, {
          completed: options?.completed ?? false,
        });
      } catch {
      }
    },
    [applyClassifyPlacements, scene.id, scene.type, isReadOnly],
  );

  const handleInteractionComplete = useCallback(() => {
    if (isReadOnly) {
      return;
    }
    enableScoringStream();
    markSceneProgress(scene.id, true);
  }, [enableScoringStream, markSceneProgress, scene.id, isReadOnly]);

  switch (scene.type) {
    case "CHOICE":
      return (
        <ChoiceSceneView
          scene={scene}
          nextScenePath={nextScenePath}
          onStageCommit={persistChoiceStage}
          readOnly={isReadOnly}
          score={scoring.scenes[scene.id]}
        />
      );
    case "CLASSIFY":
      return (
        <ClassifySceneView
          scene={scene}
          nextScenePath={nextScenePath}
          onStateCommit={persistClassifyState}
          readOnly={isReadOnly}
          score={scoring.scenes[scene.id]}
        />
      );
    case "INTERACTION": {
      return (
        <InteractionSceneView
          scene={scene}
          nextScenePath={nextScenePath}
          readOnly={isReadOnly}
          onSceneComplete={isReadOnly ? undefined : handleInteractionComplete}
        />
      );
    }
    case "DESCRIPTION":
      return <DescriptionSceneView scene={scene} readOnly={isReadOnly} />;
    default:
      return (
        <p className="text-sm text-slate-500">
          Waiting for generator to provide scene details.
        </p>
      );
  }
}

export function sceneFallbackLabel(scene: SimulationSceneState) {
  switch (scene.type) {
    case "CHOICE":
      return "Decision point";
    case "CLASSIFY":
      return "Sorting moment";
    case "INTERACTION":
      return "Conversation sprint";
    case "DESCRIPTION":
      return "Story beat";
    default:
      return "Scene";
  }
}

function DescriptionReferencePanel({
  description,
  onToggle,
}: {
  description: DescriptionContext | null;
  onToggle: () => void;
}) {
  const renderedDescription = useMemo(() => {
    if (!description?.markdown) {
      return null;
    }
    try {
      const normalized = normalizeDescriptionMarkdown(description.markdown);
      const ast = Markdoc.parse(normalized);
      const content = Markdoc.transform(ast, descriptionMarkdocConfig);
      return Markdoc.renderers.react(content, React, {
        components: descriptionMarkdocComponents,
      });
    } catch {
      return null;
    }
  }, [description]);

  return (
    <div
      className="relative flex h-full flex-col overflow-hidden bg-slate-50/40"
      aria-label="Description scene reference"
      data-scene-id={description?.sceneId ?? undefined}
    >
      <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur">
        <div className="space-y-0.5 overflow-hidden">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.3em] text-amber-600">
            Story source
          </p>
          <p className="truncate text-sm font-semibold text-slate-900">
            {description?.title ?? "Description scene"}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          title="Collapse panel"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>
      <div className="relative flex-1 min-h-0 overflow-y-auto">
        <div className="px-4 py-6 sm:px-6">
          {renderedDescription ? (
            <div className="prose prose-sm max-w-none text-slate-800">
              {renderedDescription}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              {description
                ? "We couldn't render the description preview. Try refreshing the scene."
                : "We'll pull the description here as soon as it finishes generating."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function SceneWorkspaceSplit({
  description,
  sceneType,
  children,
  mainClassName,
}: {
  description: DescriptionContext | null;
  sceneType: SimulationSceneState["type"];
  children: ReactNode;
  mainClassName?: string;
}) {
  // Right-side reference panel defaults: collapsed for the interactive
  // scenes (CHOICE / CLASSIFY / INTERACTION) so the work canvas owns the
  // viewport; the kid taps "Open Reference" to peek. Opens at 20% width,
  // user can drag wider from there. Description-only callers still get
  // the panel open by default.
  const startsCollapsed =
    sceneType === "CHOICE" ||
    sceneType === "CLASSIFY" ||
    sceneType === "INTERACTION";
  const defaultDescriptionSize = startsCollapsed ? 20 : 33;

  const [isExpanded, setIsExpanded] = useState(!startsCollapsed);
  const [descriptionWidthPct, setDescriptionWidthPct] = useState(
    defaultDescriptionSize,
  );

  // Reset collapse + width when the scene type changes (e.g., kid navigates
  // from a Description to a Choice). Without this the previous scene's
  // state would persist.
  useEffect(() => {
    setIsExpanded(!startsCollapsed);
    setDescriptionWidthPct(defaultDescriptionSize);
  }, [sceneType, startsCollapsed, defaultDescriptionSize]);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleDragStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const containerWidth = containerRef.current?.offsetWidth ?? 1;
      const startWidthPx = (descriptionWidthPct / 100) * containerWidth;

      const onMove = (moveEvent: MouseEvent) => {
        const delta = startX - moveEvent.clientX;
        const newDescPx = Math.max(
          0.15 * containerWidth,
          Math.min(0.5 * containerWidth, startWidthPx + delta),
        );
        setDescriptionWidthPct((newDescPx / containerWidth) * 100);
      };
      const onUp = () => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    },
    [descriptionWidthPct],
  );

  if (!description) {
    return (
      <div
        className={`flex h-full w-full flex-col overflow-hidden bg-white transition-all duration-300 ${
          mainClassName ?? ""
        }`}
      >
        {children}
      </div>
    );
  }

  const expandedWidth = isExpanded ? descriptionWidthPct : 0;

  return (
    <div ref={containerRef} className="flex h-full w-full overflow-hidden">
      <div
        className={`relative flex flex-col overflow-hidden bg-white transition-[padding] ${
          !isExpanded ? "pr-10" : ""
        } ${mainClassName ?? ""}`}
        style={{ flex: `1 1 ${100 - expandedWidth}%`, minWidth: "40%" }}
      >
        {!isExpanded ? (
          // Right-edge tab — always shows icon + label, never overlaps
          // scene chrome (HeaderBar buttons, breadcrumbs, etc.) because
          // it lives at vertical mid-height with the writing rotated to
          // run along the edge.
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            className="absolute right-0 top-1/2 z-20 flex -translate-y-1/2 items-center gap-2 rounded-l-lg border border-r-0 border-slate-200 bg-white px-3 py-4 text-[13px] font-semibold text-[#0056D2] shadow-md transition-colors hover:bg-[#EDF5FC] hover:text-[#003E9C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056D2] focus-visible:ring-offset-2"
            title="Open the reference description"
            aria-label="Open reference description"
            style={{ writingMode: "vertical-rl" }}
          >
            <PanelRightOpen
              className="h-4 w-4"
              aria-hidden
              style={{ writingMode: "horizontal-tb" }}
            />
            Open Reference
          </button>
        ) : null}
        {children}
      </div>
      {isExpanded ? (
        <div
          className="w-1.5 shrink-0 cursor-col-resize bg-[#E1E5E8] hover:bg-[#C7CDD1] transition-colors"
          onMouseDown={handleDragStart}
          role="separator"
          aria-orientation="vertical"
        />
      ) : null}
      {isExpanded ? (
        <div
          className="overflow-hidden"
          style={{ flex: `0 0 ${descriptionWidthPct}%`, minWidth: "15%" }}
        >
          <DescriptionReferencePanel
            description={description}
            onToggle={() => setIsExpanded(false)}
          />
        </div>
      ) : null}
    </div>
  );
}

function ChoiceSceneView({
  scene,
  nextScenePath,
  onStageCommit,
  onSceneComplete,
  readOnly,
  score,
}: {
  scene: SimulationSceneState;
  nextScenePath?: string;
  onStageCommit?: (
    stageId: string,
    selectedOptionIds: string[],
    options?: { completed?: boolean },
  ) => Promise<void> | void;
  onSceneComplete?: () => Promise<void> | void;
  readOnly?: boolean;
  score?: SceneScoreDescriptor;
}) {
  const { enableScoringStream, state } = useSimulation();
  const [latestScore, setLatestScore] = useState<ChoiceScoreResponse | null>(
    null,
  );
  const descriptionContext = useMemo(
    () => resolveDescriptionContext(state.tasks, scene.taskId, scene.id),
    [scene.id, scene.taskId, state.tasks],
  );
  const persistedStageOutcomes = useMemo(() => {
    const stageOutcomes = scene.choice?.state?.stageOutcomes;
    if (!stageOutcomes) {
      return null;
    }
    // Only pass stages that have been fully scored (have correctOptions).
    // Unscored stages are excluded entirely — no answer data leaks.
    const entries = Object.entries(stageOutcomes)
      .map(([stageId, outcome]) => {
        if (!stageId || !outcome) {
          return null;
        }
        const correctOptions = outcome.correctOptions ?? [];
        if (!correctOptions.length) {
          return null;
        }
        return {
          stageId,
          correctOptions,
          correctOptionDetails: outcome.correctOptionDetails ?? undefined,
          selectedOptionIds: outcome.selectedOptionIds ?? [],
          isCorrect: Boolean(outcome.isCorrect),
        } as ChoiceStageResult;
      })
      .filter((entry): entry is ChoiceStageResult => entry !== null);
    return entries.length ? entries : null;
  }, [scene.choice?.state?.stageOutcomes]);

  useEffect(() => {
    setLatestScore(null);
  }, [scene.id]);

  const handleScoreRequest = useCallback(async () => {
    const result = await requestSceneScore({
      sceneId: scene.id,
      sceneType: "choice",
    });
    setLatestScore(result);
    enableScoringStream();
    return result;
  }, [enableScoringStream, scene.id]);

  const parsed = ChoiceSceneContentSchema.safeParse(scene.choice?.content);

  if (parsed.success) {
    const content = parsed.data as ChoiceSceneContent;
    const stages: StageConfig[] = content.stages.map((stage) => {
      const options: ChoiceOption[] = stage.options.map((option) => ({
        id: option.id,
        label: option.label,
        image: option.image ?? undefined,
      }));
      return {
        id: stage.id,
        question: stage.question,
        options,
        allowUnsure: stage.allowUnsure === null ? undefined : stage.allowUnsure,
        mode: stage.mode === null ? undefined : stage.mode,
        initialSelectedOptionIds: stage.initialSelectedOptionIds,
      };
    });

    const handleComplete = async () => {
      if (onSceneComplete) {
        await onSceneComplete();
      }
    };

    return (
      <SceneWorkspaceSplit
        description={descriptionContext}
        sceneType={scene.type}
      >
        <ChoiceScene
          stages={stages}
          helpTip={content.helpTip ?? undefined}
          onComplete={handleComplete}
          onScoreRequest={readOnly ? undefined : handleScoreRequest}
          onStageCommit={readOnly ? undefined : onStageCommit}
          nextScenePath={nextScenePath}
          scoreResult={latestScore}
          score={score}
          initiallyCompleted={scene.progress?.completed ?? false}
          initialStageOutcomes={persistedStageOutcomes}
          data-id={scene.id}
        />
      </SceneWorkspaceSplit>
    );
  }

  return (
    <SceneWorkspaceSplit
      description={descriptionContext}
      sceneType={scene.type}
    >
      <div className="flex h-full flex-1 items-center justify-center px-4 py-8">
        <p className="text-sm text-slate-500">
          Scene will present a guided choice once the generator provides prompt
          data.
        </p>
      </div>
    </SceneWorkspaceSplit>
  );
}

function ClassifySceneView({
  scene,
  nextScenePath,
  onStateCommit,
  onSceneComplete,
  readOnly,
  score,
}: {
  scene: SimulationSceneState;
  nextScenePath?: string;
  onStateCommit?: (
    items: ClassifyItem[],
    options?: {
      completed?: boolean;
      previousPlacements?: Record<string, string | null>;
    },
  ) => Promise<void> | void;
  onSceneComplete?: () => Promise<void> | void;
  readOnly?: boolean;
  score?: SceneScoreDescriptor;
}) {
  const { enableScoringStream, state } = useSimulation();
  const [latestScore, setLatestScore] = useState<ClassifyScoreResponse | null>(
    null,
  );
  const descriptionContext = useMemo(
    () => resolveDescriptionContext(state.tasks, scene.taskId, scene.id),
    [scene.id, scene.taskId, state.tasks],
  );

  useEffect(() => {
    setLatestScore(null);
  }, [scene.id]);

  const handleScoreRequest = useCallback(async () => {
    const result = await requestSceneScore({
      sceneId: scene.id,
      sceneType: "classify",
    });
    setLatestScore(result);
    enableScoringStream();
    return result;
  }, [enableScoringStream, scene.id]);

  const parsed = ClassifySceneContentSchema.safeParse(scene.classify?.content);

  if (parsed.success) {
    const content = parsed.data as ClassifySceneContent;
    const bins: ClassifyBin[] = content.bins.map((bin) => ({
      id: bin.id,
      name: bin.name,
      color: bin.color ?? "text-slate-700",
      bgColor: bin.bgColor ?? "bg-slate-50",
      borderColor: bin.borderColor ?? "border-slate-200",
    }));
    const placements = scene.classify?.state?.placements ?? null;
    const items: ClassifyItem[] = content.items.map((item) => ({
      id: item.id,
      name: item.name,
      image: item.image ?? undefined,
      binId:
        placements && Object.prototype.hasOwnProperty.call(placements, item.id)
          ? (placements[item.id] ?? undefined)
          : undefined,
      // correctBinId intentionally omitted — never send answers to client.
      // Green/red feedback comes from server scoring via feedbackByItemId.
    }));

    const handleComplete = async () => {
      if (onSceneComplete) {
        await onSceneComplete();
      }
    };

    return (
      <SceneWorkspaceSplit
        description={descriptionContext}
        sceneType={scene.type}
      >
        <ClassifyScene
          items={items}
          bins={bins}
          labels={
            content.labels
              ? {
                  itemsHeading: content.labels.itemsHeading ?? undefined,
                  submitTitle: content.labels.submitTitle ?? undefined,
                  emptyStateMessage:
                    content.labels.emptyStateMessage ?? undefined,
                }
              : undefined
          }
          helpTip={content.helpTip ?? undefined}
          onStateCommit={readOnly ? undefined : onStateCommit}
          onComplete={handleComplete}
          onScoreRequest={readOnly ? undefined : handleScoreRequest}
          scoreResult={latestScore}
          score={score}
          nextScenePath={nextScenePath}
          initiallyCompleted={scene.progress?.completed ?? false}
          data-id={scene.id}
        />
      </SceneWorkspaceSplit>
    );
  }

  return (
    <SceneWorkspaceSplit
      description={descriptionContext}
      sceneType={scene.type}
    >
      <div className="flex h-full flex-1 items-center justify-center px-4 py-8">
        <p className="text-sm text-slate-500">
          Classification artifacts will stream in shortly.
        </p>
      </div>
    </SceneWorkspaceSplit>
  );
}

function InteractionSceneView({
  scene,
  nextScenePath,
  readOnly,
  onSceneComplete,
}: {
  scene: SimulationSceneState;
  nextScenePath?: string;
  readOnly?: boolean;
  onSceneComplete?: () => Promise<void> | void;
}) {
  const { scoring, state } = useSimulation();
  const descriptionContext = useMemo(
    () => resolveDescriptionContext(state.tasks, scene.taskId, scene.id),
    [scene.id, scene.taskId, state.tasks],
  );
  const parsed = InteractionSceneContentSchema.safeParse(
    scene.interaction?.content,
  );

  if (parsed.success) {
    const content = parsed.data as InteractionSceneContent;
    const sceneScore = scoring.scenes[scene.id];
    const scored =
      sceneScore?.status === "completed" &&
      typeof sceneScore.score === "number";
    const props: InteractionSceneProps = {
      sceneId: scene.id,
      persona: {
        name: content.persona.name,
        role: content.persona.role || undefined,
        style: content.persona.style || undefined,
        voice: content.persona.voice || undefined,
      },
      title: scene.title ?? "Interaction",
      briefing: {
        opening: content.briefing.opening || "",
        summary: content.briefing.summary || undefined,
        setting: content.briefing.setting || undefined,
      },
      objectives: content.objectives,
      limits: content.limits || undefined,
      readingLevel: content.readingLevel || undefined,
      difficulty: content.difficulty || undefined,
      nextScenePath,
    };

    return (
      <SceneWorkspaceSplit
        description={descriptionContext}
        sceneType={scene.type}
      >
        <InteractionScene
          {...props}
          onSceneComplete={onSceneComplete}
          scored={scored}
          readOnly={readOnly}
          data-id={scene.id}
        />
      </SceneWorkspaceSplit>
    );
  }

  return (
    <SceneWorkspaceSplit
      description={descriptionContext}
      sceneType={scene.type}
    >
      <p className="text-sm text-slate-500">
        Dialogue scaffolding will appear here once the assistant drafts it.
      </p>
    </SceneWorkspaceSplit>
  );
}

function DescriptionSceneView({
  scene,
  readOnly,
}: {
  scene: SimulationSceneState;
  readOnly?: boolean;
}) {
  const { markSceneProgress } = useSimulation();
  const markdown = scene.descriptionDocument?.markdown as
    | string
    | undefined
    | null;

  useEffect(() => {
    if (readOnly || !markdown || scene.progress?.completed) {
      return;
    }
    let cancelled = false;
    const persistCompletion = async () => {
      try {
        const response = await fetch("/api/simulations/scenes/progress", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sceneId: scene.id,
            completed: true,
          }),
        });
        if (!response.ok) {
          throw new Error(await response.text());
        }
        if (!cancelled) {
          markSceneProgress(scene.id, true);
        }
      } catch {
      }
    };
    void persistCompletion();
    return () => {
      cancelled = true;
    };
  }, [
    markdown,
    markSceneProgress,
    readOnly,
    scene.id,
    scene.progress?.completed,
  ]);

  if (!markdown) {
    return (
      <p className="text-sm text-slate-500">
        Story setup will appear here once the generator provides it.
      </p>
    );
  }

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      data-id={scene.id}
    >
      <DescriptionScene markdown={markdown} title={scene.title} />
    </div>
  );
}
