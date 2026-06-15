"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  NOT_LAUNCHED,
  RETURN_TO_LESSON,
  TOOL_SESSION_BUTTON_LABELS,
} from "@/lib/curriculum/constants";
import type { LessonToolSessionStatus } from "@/lib/curriculum/types";
import { safeReturnTo } from "@/lib/utils";

const LOADING = "loading" as const;

interface ReturnToLessonProps {
  label?: string;
  className?: string;
}

export function ReturnToLesson({ label, className }: ReturnToLessonProps) {
  const searchParams = useSearchParams();
  const router = useRouter();

  const fromLessonParam = searchParams.get("fromLesson");
  const legacyLessonId =
    fromLessonParam &&
    fromLessonParam !== "true" &&
    fromLessonParam !== "1"
      ? fromLessonParam
      : null;
  const fromLesson =
    fromLessonParam === "true" ||
    fromLessonParam === "1" ||
    Boolean(legacyLessonId);
  const lessonId = legacyLessonId ?? searchParams.get("curriculumLessonId");
  const classId =
    searchParams.get("classId") ?? searchParams.get("curriculumClassId");
  const returnTo = safeReturnTo(searchParams.get("returnTo"));

  const [sessionState, setSessionState] = useState<
    LessonToolSessionStatus["status"] | typeof LOADING
  >(LOADING);

  useEffect(() => {
    if (!lessonId || !classId) return;

    fetch(`/api/curriculum/classes/${classId}/lessons/${lessonId}/tool-session`)
      .then((res) => res.json())
      .then((json: { data?: LessonToolSessionStatus }) => {
        setSessionState(json.data?.status ?? NOT_LAUNCHED);
      })
      .catch(() => setSessionState(NOT_LAUNCHED));
  }, [lessonId, classId]);

  if (!fromLesson && !lessonId && !classId) return null;

  const lessonHref =
    returnTo ??
    (lessonId && classId
      ? `/curriculum/classes/${classId}/lessons/${lessonId}`
      : null);

  if (!lessonHref) return null;

  const buttonLabel =
    label ??
    (sessionState === LOADING
      ? RETURN_TO_LESSON
      : TOOL_SESSION_BUTTON_LABELS[sessionState]);

  return (
    <Button
      variant="outline"
      className={className}
      disabled={sessionState === LOADING && !returnTo}
      onClick={() => router.push(lessonHref)}
      aria-label={RETURN_TO_LESSON}
    >
      {sessionState === LOADING ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <ArrowLeft className="h-4 w-4" />
      )}
      {buttonLabel}
    </Button>
  );
}
