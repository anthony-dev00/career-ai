"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useSimulation } from "@/components/simulation/state/SimulationProvider";
import { sceneFallbackLabel } from "@/components/simulation/scene/SceneRenderer";
import { sceneHasContent } from "@/components/simulation/shared/scene-helpers";
import { SimulationScoreMeter } from "@/components/simulation/shared/SimulationScoreMeter";
import {
  SceneTypeBadge,
  getSceneTypeIcon,
} from "@/components/simulation/shared/SceneTypeBadge";
import type {
  SimulationSceneState,
  SimulationTaskState,
} from "@/types/simulations/session";
import { Button } from "@instructure/ui";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";

// ---------------------------------------------------------------------------
// Score helpers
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

function getTaskScore(
  task: SimulationTaskState,
  scoring: Record<string, { score?: number; status?: string } | undefined>,
): number | null {
  const scores = task.scenes
    .map((s) => getSceneScore(s, scoring))
    .filter((s): s is number => s !== null);
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

// ---------------------------------------------------------------------------
// Main Page Component
// ---------------------------------------------------------------------------

export function TaskDetailView({ taskId }: { taskId: string }) {
  const { state, scoring, basePath } = useSimulation();
  const router = useRouter();

  const task = useMemo(() => {
    const foundIndex = state.tasks.findIndex((item) => item.id === taskId);
    return foundIndex >= 0
      ? (state.tasks[foundIndex] as SimulationTaskState)
      : null;
  }, [state.tasks, taskId]);

  const taskScore = task ? getTaskScore(task, scoring.scenes) : null;

  if (!task) {
    return (
      <div className="flex-1 h-full overflow-y-auto">
        <div className="p-6 lg:p-10 max-w-3xl mx-auto space-y-6">
          <TaskLoadingSkeleton hasAnyTasks={state.tasks.length > 0} />
        </div>
      </div>
    );
  }

  const firstReadyScene = task.scenes.find((s) => sceneHasContent(s));

  return (
    <div className="flex-1 h-full overflow-y-auto">
      <div className="p-6 lg:p-10 max-w-3xl mx-auto space-y-6">
        {/* Back + title */}
        <div className="space-y-2">
          <button
            onClick={() => router.push(basePath)}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="size-3.5" /> Back to tasks
          </button>
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <h1
                className="text-2xl text-foreground"
                style={{ fontWeight: 600 }}
              >
                {task.name ?? "Task details incoming"}
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                {task.goal ?? task.description ?? "Scenes are drafting."}
              </p>
            </div>
            <SimulationScoreMeter
              score={taskScore}
              size="md"
              label="Task Score"
            />
          </div>
        </div>

        {/* Scenes */}
        <div className="space-y-2">
          {task.scenes.map((scene, i) => {
            const Icon = getSceneTypeIcon(scene.type);
            const isDone = scene.progress?.completed;
            const isReady = sceneHasContent(scene);
            const score = getSceneScore(scene, scoring.scenes);
            const sceneHref = `${basePath}/${task.id}/${scene.id}`;

            const content = (
              <div className="flex items-center gap-4 w-full">
                <div
                  className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${
                    isDone
                      ? "bg-emerald-50 border border-emerald-200"
                      : "bg-muted"
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="size-4 text-emerald-600" />
                  ) : (
                    <Icon className="size-4 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <SceneTypeBadge type={scene.type} />
                    <span className="text-xs text-muted-foreground">
                      Step {i + 1}
                    </span>
                  </div>
                  <p
                    className="text-sm text-foreground"
                    style={{ fontWeight: 500 }}
                  >
                    {scene.title ?? sceneFallbackLabel(scene)}
                  </p>
                </div>
                <SimulationScoreMeter score={score} size="sm" />
                <ChevronRight className="size-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
              </div>
            );

            if (isReady) {
              return (
                <Link
                  key={scene.id}
                  href={sceneHref}
                  className="w-full text-left bg-white border border-border rounded-xl p-4 hover:border-primary/30 hover:shadow-sm transition-all group flex items-center gap-4"
                >
                  {content}
                </Link>
              );
            }

            return (
              <div
                key={scene.id}
                className="w-full bg-white border border-dashed border-border rounded-xl p-4 opacity-60 flex items-center gap-4"
              >
                {content}
              </div>
            );
          })}

          {/* Skeleton scene rows during generation */}
          {task.scenes.length === 0 &&
            Array.from({ length: 3 }).map((_, i) => (
              <SkeletonSceneRow key={`skel-scene-${i}`} />
            ))}
        </div>

        {/* Quick start */}
        {firstReadyScene && (
          <Button
            color="primary"
            display="block"
            onClick={() =>
              router.push(`${basePath}/${task.id}/${firstReadyScene.id}`)
            }
          >
            Start First Scene
          </Button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Loading Skeletons
// ---------------------------------------------------------------------------

function TaskLoadingSkeleton({ hasAnyTasks }: { hasAnyTasks: boolean }) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-3 w-24 rounded animate-pulse bg-[#E1E5E8]" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 space-y-2">
            <div className="h-7 w-64 rounded animate-pulse bg-[#E1E5E8]" />
            <div className="h-4 w-80 max-w-full rounded animate-pulse bg-[#E1E5E8]" />
          </div>
          <div className="size-14 rounded-full animate-pulse bg-[#E1E5E8]" />
        </div>
      </div>
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonSceneRow key={i} />
        ))}
      </div>
      <p className="text-sm text-center text-muted-foreground">
        {hasAnyTasks
          ? "We couldn't locate this task yet. It may still be compiling."
          : "Tasks are still being generated. We'll land you here soon."}
      </p>
    </div>
  );
}

function SkeletonSceneRow() {
  return (
    <div className="bg-white border border-dashed border-border rounded-xl p-4 flex items-center gap-4">
      <div className="size-9 rounded-lg shrink-0 animate-pulse bg-[#E1E5E8]" />
      <div className="flex-1 space-y-1.5">
        <div className="flex gap-2">
          <div className="h-4 w-12 rounded-full animate-pulse bg-[#E1E5E8]" />
          <div className="h-4 w-10 rounded animate-pulse bg-[#E1E5E8]" />
        </div>
        <div className="h-4 w-48 rounded animate-pulse bg-[#E1E5E8]" />
      </div>
      <div className="size-10 rounded-full shrink-0 animate-pulse bg-[#E1E5E8]" />
    </div>
  );
}
