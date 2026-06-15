"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";

import { useSimulation } from "@/components/simulation/state/SimulationProvider";
import { SimulationSceneRenderer } from "@/components/simulation/scene/SceneRenderer";
import { sceneFallbackLabel } from "@/components/simulation/scene/SceneRenderer";
import {
  sceneHasContent,
  isScoreUnlocked,
} from "@/components/simulation/shared/scene-helpers";
import { SimulationScoreMeter } from "@/components/simulation/shared/SimulationScoreMeter";
import { SceneTypeBadge } from "@/components/simulation/shared/SceneTypeBadge";
import { cn } from "@/lib/utils";
import { Button } from "@instructure/ui";
import type {
  SimulationSceneState,
  SimulationTaskState,
} from "@/types/simulations/session";

// ---------------------------------------------------------------------------
// Score helper
// ---------------------------------------------------------------------------

function getSceneScore(
  scene: SimulationSceneState,
  scoring: Record<string, { score?: number; status?: string } | undefined>,
): number | null {
  if (!scene.progress?.completed) return null;
  const s = scoring[scene.id];
  if (s?.status === "completed" && typeof s.score === "number") {
    return Math.round(s.score);
  }
  if (scene.type === "DESCRIPTION") return 100;
  return null;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function SceneDetailView({
  taskId,
  sceneId,
  initialScene,
}: {
  taskId: string;
  sceneId: string;
  initialScene?: SimulationSceneState;
}) {
  const { state, hydrateScene, scoring, basePath, resultsPath } =
    useSimulation();
  const router = useRouter();

  useEffect(() => {
    if (initialScene) {
      hydrateScene(initialScene);
    }
  }, [hydrateScene, initialScene]);

  const {
    task,
    scene: derivedScene,
    sceneIndex,
    totalScenes,
    previousScene,
    nextScene,
  } = useMemo(() => {
    const foundTaskIndex = state.tasks.findIndex((task) => task.id === taskId);
    const foundTask =
      foundTaskIndex >= 0
        ? (state.tasks[foundTaskIndex] as SimulationTaskState)
        : null;
    const orderedScenes = foundTask
      ? [...foundTask.scenes].sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        )
      : [];
    const foundSceneIndex = orderedScenes.findIndex(
      (scn) => scn.id === sceneId,
    );
    const foundScene =
      foundSceneIndex >= 0
        ? (orderedScenes[foundSceneIndex] as SimulationSceneState)
        : null;

    const previousEntry =
      foundSceneIndex > 0
        ? {
            taskId: foundTask?.id ?? null,
            scene: orderedScenes[foundSceneIndex - 1],
          }
        : null;

    // Only allow jumping to the next task once the current task has finished drafting
    // all of its scenes (content exists). Otherwise keep the flow inside the task.
    const currentTaskFullyDrafted =
      orderedScenes.length > 0 &&
      orderedScenes.every((scene) => sceneHasContent(scene));
    let nextEntry =
      foundSceneIndex >= 0 && foundSceneIndex < orderedScenes.length - 1
        ? {
            taskId: foundTask?.id ?? null,
            scene: orderedScenes[foundSceneIndex + 1],
          }
        : null;

    if (!nextEntry && currentTaskFullyDrafted && foundTaskIndex >= 0) {
      const nextTask = state.tasks
        .slice(foundTaskIndex + 1)
        .find((task) => task.scenes.some((scene) => sceneHasContent(scene)));
      if (nextTask) {
        const firstReadyScene = [...nextTask.scenes].find((scene) =>
          sceneHasContent(scene),
        );
        if (firstReadyScene) {
          nextEntry = { taskId: nextTask.id, scene: firstReadyScene };
        }
      }
    }

    const toNavTarget = (
      entry: { taskId: string | null; scene: SimulationSceneState } | null,
    ) =>
      entry && entry.taskId
        ? {
            path: `${basePath}/${entry.taskId}/${entry.scene.id}`,
            label: getSceneDisplayTitle(entry.scene, state.session.role),
            type: entry.scene.type,
            ready: sceneHasContent(entry.scene),
          }
        : null;

    return {
      task: foundTask,
      scene: foundScene,
      sceneIndex: foundSceneIndex,
      totalScenes: orderedScenes.length,
      previousScene: toNavTarget(previousEntry),
      nextScene: toNavTarget(nextEntry),
    };
  }, [sceneId, basePath, state.session.role, state.tasks, taskId]);

  const scene = derivedScene ?? initialScene ?? null;
  const nextScenePath = nextScene?.path ?? null;
  const sceneReady = scene ? sceneHasContent(scene) : false;
  const finalPhaseReady = ["completed", "paused", "error"].includes(
    state.status.phase,
  );
  const sceneCompleted = scene?.progress?.completed ?? finalPhaseReady;
  const scoreUnlocked = isScoreUnlocked(state, scoring);
  const scorePath = resultsPath;
  const taskPath = `${basePath}/${taskId}`;
  const sceneScore = scene ? getSceneScore(scene, scoring.scenes) : null;

  if (!task) {
    return (
      <SceneMessageContainer>
        <MissingTaskMessage hasAnyTasks={state.tasks.length > 0} />
      </SceneMessageContainer>
    );
  }

  if (!scene) {
    return (
      <SceneMessageContainer>
        <SceneGeneratingMessage />
      </SceneMessageContainer>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-background">
      {/* ── Top bar ── */}
      <div className="shrink-0 border-b border-border bg-white px-4 py-2.5">
        <div className="flex items-center gap-3">
          {/* Back to task */}
          <button
            onClick={() => router.push(taskPath)}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors shrink-0"
          >
            <ChevronLeft className="size-3.5" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <div className="h-5 w-px bg-border shrink-0" />

          {/* Scene type + title */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <SceneTypeBadge type={scene.type} />
            <span
              className="text-sm text-foreground truncate"
              style={{ fontWeight: 500 }}
            >
              {scene.title ?? sceneFallbackLabel(scene)}
            </span>
          </div>

          {/* Completion check */}
          {sceneCompleted && (
            <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
          )}

          {/* Score */}
          <SimulationScoreMeter score={sceneScore} size="sm" />

          {/* Position indicator */}
          {totalScenes > 0 && sceneIndex >= 0 && (
            <span className="text-xs text-muted-foreground shrink-0">
              {sceneIndex + 1}/{totalScenes}
            </span>
          )}
        </div>
      </div>

      {/* ── Scene content ── */}
      <div className="min-h-0 flex-1 overflow-hidden p-2 lg:p-3">
        <SimulationSceneRenderer
          scene={scene}
          nextScenePath={nextScenePath ?? undefined}
        />
      </div>

      {/* ── Bottom nav ── */}
      <SceneFlowControls
        previousScene={previousScene}
        nextScene={nextScene}
        canAdvance={sceneCompleted}
        sceneReady={sceneReady}
        completionReady={finalPhaseReady}
        scoreUnlocked={scoreUnlocked}
        scorePath={scorePath}
        sceneIndex={sceneIndex}
        totalScenes={totalScenes}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Nav Target Type
// ---------------------------------------------------------------------------

interface SceneNavTarget {
  path: string;
  label: string;
  type: SimulationSceneState["type"];
  ready: boolean;
}

// ---------------------------------------------------------------------------
// Flow Controls Bar
// ---------------------------------------------------------------------------

function SceneFlowControls({
  previousScene,
  nextScene,
  canAdvance,
  sceneReady,
  completionReady,
  scoreUnlocked,
  scorePath,
  sceneIndex,
  totalScenes,
}: {
  previousScene: SceneNavTarget | null;
  nextScene: SceneNavTarget | null;
  canAdvance: boolean;
  sceneReady: boolean;
  completionReady: boolean;
  scoreUnlocked: boolean;
  scorePath: string;
  sceneIndex: number;
  totalScenes: number;
}) {
  const previousHref = previousScene?.path;
  const nextIsFinal = !nextScene;
  const nextHref = (() => {
    if (!sceneReady || !canAdvance) {
      return undefined;
    }
    if (nextScene) {
      return nextScene.ready ? nextScene.path : undefined;
    }
    return completionReady && scoreUnlocked ? scorePath : undefined;
  })();
  const nextDisabledReason = (() => {
    if (!sceneReady) {
      return "This scene is still drafting. Hang tight.";
    }
    if (!canAdvance) {
      return "Complete this scene to unlock what's next.";
    }
    if (nextScene && !nextScene.ready) {
      return "The next scene is still drafting.";
    }
    if (!nextScene && !completionReady) {
      return "We'll activate Complete once every scene finishes generating.";
    }
    if (!nextScene && completionReady && !scoreUnlocked) {
      return "Scores unlock after every scene is completed.";
    }
    return null;
  })();

  return (
    <div className="shrink-0 border-t border-border bg-white px-4 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <NavButton
          direction="previous"
          label="Previous"
          href={previousHref}
          disabled={!previousHref}
        />

        <div className="flex-1 text-center min-w-0">
          {nextDisabledReason ? (
            <p className="text-xs text-muted-foreground truncate">
              {nextDisabledReason}
            </p>
          ) : totalScenes > 0 && sceneIndex >= 0 ? (
            <div className="flex items-center justify-center gap-1">
              {Array.from({ length: totalScenes }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    "size-1.5 rounded-full transition-colors",
                    i === sceneIndex
                      ? "bg-primary"
                      : i < sceneIndex
                        ? "bg-primary/40"
                        : "bg-border",
                  )}
                />
              ))}
            </div>
          ) : null}
        </div>

        <NavButton
          direction="next"
          label={
            nextIsFinal ? (completionReady ? "Complete" : "Waiting") : "Next"
          }
          href={nextHref}
          disabled={!nextHref}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Nav Button (uses design system Button)
// ---------------------------------------------------------------------------

function NavButton({
  direction,
  label,
  href,
  disabled,
}: {
  direction: "previous" | "next";
  label: string;
  href?: string;
  disabled?: boolean;
}) {
  const color = direction === "previous" ? "secondary" : "primary";
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  const router = useRouter();

  return (
    <Button
      color={color}
      size="small"
      disabled={disabled || !href}
      onClick={() => {
        if (href) router.push(href);
      }}
      renderIcon={
        direction === "previous" ? <Icon className="size-4" /> : undefined
      }
    >
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {label}
        {direction === "next" ? <Icon className="size-4" aria-hidden /> : null}
      </span>
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Empty / Loading / Error States
// ---------------------------------------------------------------------------

function MissingTaskMessage({ hasAnyTasks }: { hasAnyTasks: boolean }) {
  return (
    <SceneNote
      message={
        hasAnyTasks
          ? "We couldn't find this task. Double-check the link or choose another scene."
          : "Tasks are still spinning up. We'll land you here once the first one is ready."
      }
    />
  );
}

function SceneGeneratingMessage() {
  return (
    <SceneNote message="This scene is still being drafted. We'll nudge you back in as soon as the generator fills it in." />
  );
}

function SceneMessageContainer({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-background p-6">
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}

function SceneNote({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
      <div className="space-y-2">
        <div className="mx-auto h-8 w-8 rounded-full animate-pulse bg-[#E1E5E8]" />
        <div className="mx-auto h-3 w-32 rounded animate-pulse bg-[#E1E5E8]" />
      </div>
      <p>{message}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getSceneDisplayTitle(
  scene: SimulationSceneState,
  sessionRole?: string | null,
) {
  if (scene.type === "INTERACTION" && sessionRole?.trim()) {
    return sessionRole;
  }
  return scene.title ?? sceneFallbackLabel(scene);
}
