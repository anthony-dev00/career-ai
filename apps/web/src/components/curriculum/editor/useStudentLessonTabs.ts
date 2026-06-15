"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LessonActivity } from "@/lib/curriculum/lesson-content-utils";

/** A single tab in the lesson view's tab bar. */
export interface LessonTab {
  key: string;
  label: string;
  fullLabel?: string;
  kind: "lesson" | "activity" | "tool" | "journal";
  stepNumber?: number;
}

interface UseStudentLessonTabsArgs {
  lessonActivities: LessonActivity[];
  hasTool: boolean;
  toolLabel: string;
  hasEmbeddedJournalWidget: boolean;
  reflectionPrompt: string | null | undefined;
}

interface UseStudentLessonTabsResult {
  tabs: LessonTab[];
  activeTab: string;
  setActiveTab: (key: string) => void;
  activeTabObj: LessonTab | undefined;
}

const MAX_LABEL = 26;

function truncateLabel(s: string): string {
  return s.length > MAX_LABEL ? `${s.slice(0, MAX_LABEL - 1)}…` : s;
}

/**
 * Owns the lesson view's tab state and URL round-trip.
 *
 * Responsibilities:
 *   - Build the `tabs` list from `lessonActivities`, tool config, and the
 *     reflection-prompt fallback.
 *   - Hydrate `activeTab` from the `?activity=<key>` URL param on mount.
 *   - Reset to `"lesson"` when the URL points at a stale key that no longer
 *     exists in the lesson (content edit, bookmarked deleted activity).
 *   - Mirror `activeTab` back to the URL via `history.replaceState` whenever
 *     the user clicks a tab.
 *
 * Returns the same shape the original inline code computed, so callers
 * keep operating on `activeTabObj.kind === "activity"` etc.
 */
export function useStudentLessonTabs(
  args: UseStudentLessonTabsArgs,
): UseStudentLessonTabsResult {
  const {
    lessonActivities,
    hasTool,
    toolLabel,
    hasEmbeddedJournalWidget,
    reflectionPrompt,
  } = args;

  // Default to "lesson" on the server; the mount effect below hydrates
  // from `?activity=` so SSR markup matches the first client render
  // (no hydration mismatch).
  const [activeTab, setActiveTab] = useState<string>("lesson");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const v = new URLSearchParams(window.location.search).get("activity");
    if (v && v.length > 0) setActiveTab(v);
  }, []);

  const tabs = useMemo<LessonTab[]>(() => {
    const list: LessonTab[] = [
      { key: "lesson", label: "Lesson", kind: "lesson" },
    ];
    for (const a of lessonActivities) {
      list.push({
        key: a.stepKey,
        label: truncateLabel(a.title),
        fullLabel: a.title,
        kind: "activity",
        stepNumber: a.stepNumber,
      });
    }
    if (hasTool) {
      list.push({
        key: "tool",
        label: truncateLabel(toolLabel),
        fullLabel: toolLabel,
        kind: "tool",
      });
    }
    if (!hasEmbeddedJournalWidget && !!reflectionPrompt) {
      list.push({ key: "journal", label: "Reflection", kind: "journal" });
    }
    return list;
  }, [
    lessonActivities,
    hasTool,
    toolLabel,
    hasEmbeddedJournalWidget,
    reflectionPrompt,
  ]);

  const activeTabObj = useMemo(
    () => tabs.find((t) => t.key === activeTab) ?? tabs[0],
    [tabs, activeTab],
  );

  // Stale-bookmark guard: if the URL hydrated an `activeTab` that no
  // longer exists in `tabs`, snap back to "lesson" instead of rendering
  // an empty viewer.
  useEffect(() => {
    if (tabs.length === 0) return;
    if (!tabs.some((t) => t.key === activeTab)) {
      setActiveTab("lesson");
    }
  }, [tabs, activeTab]);

  // Skip URL writes on the very first commit. The mount-hydrate effect
  // above runs in the same commit and may queue a `setActiveTab` from
  // `?activity=`, but its setState hasn't applied yet when this effect
  // first runs — so without the skip we'd `replaceState` once to clear
  // the query (using the stale "lesson" default), then once more after
  // re-render to put it back. Net: a flicker and two replaceState calls
  // on every page load that has `?activity=` in the URL.
  const urlSyncRanRef = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!urlSyncRanRef.current) {
      urlSyncRanRef.current = true;
      return;
    }
    const url = new URL(window.location.href);
    if (activeTab === "lesson") {
      url.searchParams.delete("activity");
    } else {
      url.searchParams.set("activity", activeTab);
    }
    const next = url.pathname + (url.search ? url.search : "") + url.hash;
    if (
      next !==
      window.location.pathname + window.location.search + window.location.hash
    ) {
      window.history.replaceState(window.history.state, "", next);
    }
  }, [activeTab]);

  const setActiveTabStable = useCallback((key: string) => {
    setActiveTab(key);
  }, []);

  return { tabs, activeTab, setActiveTab: setActiveTabStable, activeTabObj };
}
