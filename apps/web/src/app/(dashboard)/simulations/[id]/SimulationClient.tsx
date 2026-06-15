"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  Button,
  Text,
  Pill,
  Spinner,
  View,
} from "@instructure/ui";

import { useSimulation } from "@/components/simulation/state/SimulationProvider";
import {
  isScoreUnlocked,
} from "@/components/simulation/shared/scene-helpers";
import {
  SimulationScoreMeter,
} from "@/components/simulation/shared/SimulationScoreMeter";
import {
  getSceneTypeIcon,
} from "@/components/simulation/shared/SceneTypeBadge";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import type {
  SimulationTaskState,
  SimulationSceneState,
} from "@/types/simulations/session";

const FINAL_PHASES = new Set(["completed", "paused", "error"]);

// ---------------------------------------------------------------------------
// Score helpers (local, per-scene heuristic for overview)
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
// Main Overview Component
// ---------------------------------------------------------------------------

export function SimulationClient() {
  const { state, scoring, mode, basePath, resultsPath } = useSimulation();
  const readyForReview =
    FINAL_PHASES.has(state.status.phase) && isScoreUnlocked(state, scoring);
  const orderedTasks = useMemo(() => state.tasks, [state.tasks]);

  const isGenerating = mode === "interactive" && !FINAL_PHASES.has(state.status.phase);

  return (
    <View as="div" overflowY="auto" height="100%" width="100%">
      <div className="p-6 lg:p-10 max-w-3xl mx-auto space-y-6" data-tour="simulation-tasks">
        {/* Results CTA */}
        {readyForReview && (
          <Button color="primary" display="block" href={resultsPath} as="a">
            View Results
          </Button>
        )}

        {/* Tasks */}
        <div className="space-y-3">
          {orderedTasks.map((task, ti) => {
            const done = task.scenes.filter(
              (s) => s.progress?.completed,
            ).length;
            const total = task.scenes.length;
            const allDone = total > 0 && done === total;
            const taskScore = getTaskScore(task, scoring.scenes);

            return (
              <Link
                key={task.id}
                href={`${basePath}/${task.id}`}
                className="block w-full text-left bg-white border border-border rounded-xl p-5 hover:border-primary/30 hover:shadow-sm transition-all group"
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`size-8 rounded-full flex items-center justify-center shrink-0 ${
                      allDone ? "bg-emerald-100" : "bg-primary/10"
                    }`}
                  >
                    {allDone ? (
                      <CheckCircle2 className="size-4 text-emerald-600" />
                    ) : (
                      <span
                        className="text-xs text-primary"
                        style={{ fontWeight: 600 }}
                      >
                        {ti + 1}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Text weight="bold" size="medium">
                      {task.name ?? "Task details incoming"}
                    </Text>
                    <Text size="small" color="secondary">
                      {task.goal ?? task.description ?? "Scenes are drafting."}
                    </Text>
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      {task.scenes.map((scene) => {
                        const scScore = getSceneScore(scene, scoring.scenes);
                        const pillColor = scene.progress?.completed
                          ? "success"
                          : "primary";
                        return (
                          <Pill
                            key={scene.id}
                            color={pillColor}
                            renderIcon={React.createElement(getSceneTypeIcon(scene.type), {
                              className: "size-2.5",
                            })}
                          >
                            {scene.type === "DESCRIPTION"
                              ? "Read"
                              : scene.type === "CHOICE"
                                ? "Choose"
                                : scene.type === "CLASSIFY"
                                  ? "Classify"
                                  : "Interact"}
                            {scScore !== null && (
                              <span className="ml-0.5">{scScore}</span>
                            )}
                          </Pill>
                        );
                      })}
                      <span className="text-xs text-muted-foreground ml-auto">
                        {done}/{total}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <SimulationScoreMeter score={taskScore} size="sm" />
                    <ChevronRight className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
                  </div>
                </div>
              </Link>
            );
          })}

          {/* Spinner task placeholders during generation */}
          {isGenerating && orderedTasks.length < 4 && (
            <div className="flex items-center justify-center py-6">
              <Spinner renderTitle="Generating tasks" size="medium" />
            </div>
          )}
        </div>
        <ModuleTourWrapper moduleId="simulation" enabled={true} />
      </div>
    </View>
  );
}
