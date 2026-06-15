"use client";

import { useEffect, useRef } from "react";
import type { CurriculumToolType } from "@/lib/curriculum/types";

interface CurriculumCompletionTriggerProps {
  toolSessionId: string;
  toolType?: CurriculumToolType;
  score?: number | null;
  curriculumClassId: string | null;
  curriculumLessonId: string | null;
}

/**
 * Invisible client component that fires a one-shot POST to mark the
 * curriculum lesson as complete. Used by server-rendered results pages
 * that cannot use hooks directly.
 */
export function CurriculumCompletionTrigger({
  toolSessionId,
  toolType,
  score,
  curriculumClassId,
  curriculumLessonId,
}: CurriculumCompletionTriggerProps) {
  const calledRef = useRef(false);

  useEffect(() => {
    if (!curriculumClassId || !curriculumLessonId || calledRef.current) return;
    calledRef.current = true;
    fetch(
      `/api/curriculum/classes/${curriculumClassId}/lessons/${curriculumLessonId}/complete`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolSessionId, toolType, score }),
      },
    ).catch(() => undefined);
  }, [toolSessionId, toolType, score, curriculumClassId, curriculumLessonId]);

  return null;
}
