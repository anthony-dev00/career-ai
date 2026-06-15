"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { QuizEmptyState } from "./QuizEmptyState";
import { QuizResultsScreen } from "./QuizResultsScreen";
import { QuizTakingScreen } from "./QuizTakingScreen";
import type { AssessmentTrailItem } from "@/components/curriculum/assessment";
import type { QuizDetail, QuizSubmitResponse } from "@/lib/curriculum/types";

type QuizState = "taking" | "submitting" | "results";

interface QuizTakingClientProps {
  quiz: QuizDetail;
  classId: string;
  unitTitle: string;
  weekTitle: string;
  unitId?: string;
  weekId?: string;
  readonly?: boolean;
}

export function QuizTakingClient({
  quiz,
  classId,
  unitTitle,
  weekTitle,
  unitId,
  weekId,
  readonly = false,
}: QuizTakingClientProps) {
  const router = useRouter();
  const [quizState, setQuizState] = useState<QuizState>("taking");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [results, setResults] = useState<QuizSubmitResponse | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const storageKey = `quiz-progress-${classId}-${quiz.id}`;
  const totalQuestions = quiz.questions.length;
  const answeredCount = Object.keys(answers).length;
  const currentQuestion = quiz.questions[currentIndex];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === totalQuestions - 1;
  const allAnswered = answeredCount === totalQuestions;
  const classHref = `/curriculum/classes/${classId}`;
  const unitHref = unitId ? `${classHref}/units/${unitId}` : classHref;
  const weekHref = weekId ? `${classHref}/weeks/${weekId}` : unitHref;
  const trail: AssessmentTrailItem[] = [
    { label: unitTitle, onClick: () => router.push(unitHref) },
    { label: weekTitle, onClick: () => router.push(weekHref) },
    { label: quiz.title },
  ];

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return;

      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;

      const questionMap = new Map(
        quiz.questions.map((question) => [
          question.id,
          new Set(question.options.map((option) => option.id)),
        ]),
      );
      const validated: Record<string, string> = {};

      for (const [questionId, selectedOptionId] of Object.entries(parsed)) {
        if (
          typeof selectedOptionId === "string" &&
          questionMap.get(questionId)?.has(selectedOptionId)
        ) {
          validated[questionId] = selectedOptionId;
        }
      }

      setAnswers(validated);
    } catch {
      // Ignore corrupt local quiz progress.
    }
  }, [storageKey, quiz.questions]);

  useEffect(() => {
    if (readonly || Object.keys(answers).length === 0) return;

    try {
      localStorage.setItem(storageKey, JSON.stringify(answers));
    } catch {
      // Ignore local storage quota errors.
    }
  }, [answers, storageKey, readonly]);

  function handleSelectOption(optionId: string) {
    if (!optionId || quizState === "submitting" || !currentQuestion) return;
    setSubmitError(null);
    setAnswers((previous) => ({ ...previous, [currentQuestion.id]: optionId }));
  }

  function handleNext() {
    if (quizState === "submitting" || isLast) return;
    setCurrentIndex((index) => index + 1);
  }

  function handlePrev() {
    if (quizState === "submitting" || isFirst) return;
    setCurrentIndex((index) => index - 1);
  }

  function handleJumpTo(index: number) {
    if (quizState === "submitting") return;
    setCurrentIndex(index);
  }

  async function handleSubmit() {
    if (!allAnswered || readonly) return;

    setQuizState("submitting");
    setSubmitError(null);

    try {
      const response = await fetch(
        `/api/curriculum/classes/${classId}/quizzes/${quiz.id}/submit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            answers: Object.entries(answers).map(([questionId, selectedOptionId]) => ({
              questionId,
              selectedOptionId,
            })),
          }),
        },
      );

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        const message = (errorBody as { error?: string }).error ?? "Submit failed";
        throw new Error(message);
      }

      const json = await response.json();
      const payload: QuizSubmitResponse = json.data ?? json;
      setResults(payload);
      setQuizState("results");

      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Ignore local storage removal errors.
      }
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
      );
      setQuizState("taking");
    }
  }

  function handleRetry() {
    setAnswers({});
    setCurrentIndex(0);
    setResults(null);
    setSubmitError(null);
    setQuizState("taking");

    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore local storage removal errors.
    }
  }

  function handleBackToWeek() {
    router.push(weekHref);
  }

  function handleExitPreview() {
    const url = new URL(window.location.href);
    url.searchParams.delete("viewAs");
    router.replace(url.pathname + url.search);
  }

  if (totalQuestions === 0) {
    return <QuizEmptyState onBack={() => router.back()} />;
  }

  if (quizState === "results" && results) {
    return (
      <QuizResultsScreen
        quiz={quiz}
        results={results}
        trail={trail}
        onBackToWeek={handleBackToWeek}
        onClassHome={() => router.push(classHref)}
        onRetry={handleRetry}
      />
    );
  }

  return (
    <QuizTakingScreen
      answers={answers}
      currentIndex={currentIndex}
      isSubmitting={quizState === "submitting"}
      onClassHome={() => router.push(classHref)}
      onExitPreview={handleExitPreview}
      onJumpTo={handleJumpTo}
      onNext={handleNext}
      onPrev={handlePrev}
      onSelectOption={handleSelectOption}
      onSubmit={handleSubmit}
      quiz={quiz}
      readonly={readonly}
      submitError={submitError}
      trail={trail}
    />
  );
}
