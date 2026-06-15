"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Fires a one-shot POST to mark the curriculum lesson as complete when the
 * tool session finishes. Only runs when both curriculumClassId and
 * curriculumLessonId are present in the URL search params.
 */
export function useCurriculumCompletion(toolSessionId: string | null) {
  const searchParams = useSearchParams();
  const calledRef = useRef(false);

  useEffect(() => {
    const lessonId = searchParams.get("curriculumLessonId");
    const classId = searchParams.get("curriculumClassId");

    if (!lessonId || !classId || !toolSessionId || calledRef.current) return;

    calledRef.current = true;

    fetch(`/api/curriculum/classes/${classId}/lessons/${lessonId}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toolSessionId }),
    }).catch(() => undefined);
  }, [toolSessionId, searchParams]);
}

/**
 * Variant for tools (Work Simulations) that cannot carry curriculum params in
 * the URL. Reads from sessionStorage using the key written by
 * NewSimulationPageClient on launch, fires the completion POST once, then
 * clears the entry.
 */
export function useCurriculumCompletionFromStorage(toolSessionId: string | null) {
  const calledRef = useRef(false);

  useEffect(() => {
    if (!toolSessionId || calledRef.current) return;

    const raw = sessionStorage.getItem(`curriculum:${toolSessionId}`);
    if (!raw) return;

    let parsed: { curriculumClassId: string; curriculumLessonId: string } | null =
      null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      sessionStorage.removeItem(`curriculum:${toolSessionId}`);
      return;
    }

    if (!parsed?.curriculumClassId || !parsed?.curriculumLessonId) return;

    calledRef.current = true;

    fetch(
      `/api/curriculum/classes/${parsed.curriculumClassId}/lessons/${parsed.curriculumLessonId}/complete`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolSessionId }),
      },
    )
      .then((res) => {
        if (res.ok) {
          sessionStorage.removeItem(`curriculum:${toolSessionId}`);
        }
      })
      .catch(() => undefined);
  }, [toolSessionId]);
}
