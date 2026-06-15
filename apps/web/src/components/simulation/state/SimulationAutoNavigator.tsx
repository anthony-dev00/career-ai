"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

import { useSimulation } from "@/components/simulation/state/SimulationProvider";

export function SimulationAutoNavigator() {
  const { state, basePath } = useSimulation();
  const router = useRouter();
  const pathname = usePathname();
  const lastTargetRef = useRef<string | null>(null);

  const phase = state.status.phase;
  const generating =
    phase !== "completed" && phase !== "error" && phase !== "idle" && phase !== "paused";
  const firstTask = state.tasks[0] ?? null;
  const firstTaskId = firstTask?.id ?? null;
  const firstSceneId = firstTask?.scenes[0]?.id ?? null;
  const firstTaskPath = firstTaskId ? `${basePath}/${firstTaskId}` : null;
  const firstScenePath =
    firstSceneId && firstTaskPath ? `${firstTaskPath}/${firstSceneId}` : null;

  useEffect(() => {
    if (!generating) {
      lastTargetRef.current = null;
      return;
    }

    if (!pathname) {
      return;
    }

    const overviewPath = basePath;

    if (!firstTaskPath) {
      return;
    }

    // Redirect from overview -> task -> scene as soon as each becomes available.
    const shouldMoveToScene =
      !!firstScenePath &&
      pathname === firstTaskPath &&
      pathname !== firstScenePath;
    if (shouldMoveToScene && lastTargetRef.current !== firstScenePath) {
      lastTargetRef.current = firstScenePath;
      router.replace(firstScenePath);
      return;
    }

    const shouldMoveToTask =
      pathname === overviewPath && pathname !== firstTaskPath;
    if (shouldMoveToTask && lastTargetRef.current !== firstTaskPath) {
      lastTargetRef.current = firstTaskPath;
      router.replace(firstTaskPath);
    }
  }, [
    basePath,
    firstSceneId,
    firstTaskId,
    generating,
    firstScenePath,
    firstTaskPath,
    pathname,
    router,
  ]);

  return null;
}
