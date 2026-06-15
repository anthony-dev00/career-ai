"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { TestInfoScreen } from "./TestInfoScreen";
import { TestResultsScreen } from "./TestResultsScreen";
import { TestTakingScreen } from "./TestTakingScreen";
import type { AssessmentTrailItem } from "@/components/curriculum/assessment";
import type {
  QuestionAnswer,
  TestDetail,
  TestSubmitRequest,
  TestSubmitResponse,
} from "@/lib/curriculum/types";

export interface TestAttemptHistoryItem {
  attemptNumber: number;
  score: number;
  passed: boolean;
  /** ISO timestamp */
  submittedAt: string;
}

type TestState = "info" | "taking" | "submitting" | "results";

interface TestClientProps {
  attempts?: TestAttemptHistoryItem[];
  classId: string;
  /**
   * When true, the screen is rendered for staff previewing the student
   * experience. Submissions are disabled and the UI surfaces a preview
   * banner with an "Exit Preview" affordance.
   */
  readonly?: boolean;
  test: TestDetail;
  unitId?: string;
  unitTitle?: string;
  weekId?: string;
  weekTitle?: string;
}

export function TestClient({
  attempts = [],
  classId,
  readonly = false,
  test,
  unitId,
  unitTitle,
  weekId,
  weekTitle,
}: TestClientProps) {
  const router = useRouter();
  const classHref = `/curriculum/classes/${classId}`;
  const unitHref = unitId ? `${classHref}/units/${unitId}` : classHref;
  const weekHref = weekId ? `${classHref}/weeks/${weekId}` : unitHref;
  const trail: AssessmentTrailItem[] = [
    unitTitle ? { label: unitTitle, onClick: () => router.push(unitHref) } : null,
    weekTitle ? { label: weekTitle, onClick: () => router.push(weekHref) } : null,
    { label: test.title },
  ].filter((item): item is AssessmentTrailItem => item !== null);
  const [state, setState] = useState<TestState>(
    !readonly && test.hasPassed ? "results" : "info",
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitResponse, setSubmitResponse] =
    useState<TestSubmitResponse | null>(null);

  const alreadyPassedResponse = useMemo<TestSubmitResponse | null>(
    () => {
      if (!test.hasPassed) return null;
      const percentage = test.bestScore ?? 0;
      // Derive a "score / total" pair from the recorded best percentage
      // so any future consumer reading `score`/`total` (without checking
      // `isAlreadyPassed`) shows a meaningful figure instead of "0 / N".
      const score = Math.round((percentage / 100) * test.questionCount);
      return {
        score,
        total: test.questionCount,
        percentage,
        passed: true,
        attemptNumber: test.attemptsTaken,
        attemptsRemaining: 0,
        results: [],
      };
    },
    [test.attemptsTaken, test.bestScore, test.hasPassed, test.questionCount],
  );

  const handleStart = useCallback(() => {
    setCurrentIndex(0);
    setAnswers({});
    setState("taking");
  }, []);

  const handleAnswer = useCallback((questionId: string, optionId: string) => {
    setAnswers((previous) => ({ ...previous, [questionId]: optionId }));
  }, []);

  const handleNavigate = useCallback((index: number) => {
    setCurrentIndex(index);
  }, []);

  const handleExitPreview = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.delete("viewAs");
    router.replace(url.pathname + url.search);
  }, [router]);

  const handleSubmit = useCallback(async () => {
    if (readonly) return;
    setState("submitting");

    const payload: TestSubmitRequest = {
      answers: Object.entries(answers).map(
        ([questionId, selectedOptionId]): QuestionAnswer => ({
          questionId,
          selectedOptionId,
        }),
      ),
    };

    try {
      const response = await fetch(
        `/api/curriculum/classes/${classId}/tests/${test.id}/submit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) throw new Error("Submission failed");

      const json = (await response.json()) as
        | TestSubmitResponse
        | { data: TestSubmitResponse };
      const data: TestSubmitResponse =
        "data" in json && json.data ? json.data : (json as TestSubmitResponse);
      setSubmitResponse(data);
      setState("results");
    } catch {
      setState("taking");
      toast.error("Submission failed. Please try again.");
    }
  }, [answers, classId, readonly, test.id]);

  const handleRetry = useCallback(() => {
    setCurrentIndex(0);
    setAnswers({});
    setSubmitResponse(null);
    setState("taking");
  }, []);

  const effectiveResponse = submitResponse ?? alreadyPassedResponse;
  const isAlreadyPassed = submitResponse === null && test.hasPassed;

  if (state === "info") {
    return (
      <TestInfoScreen
        attempts={attempts}
        onClassHome={() => router.push(classHref)}
        onExitPreview={readonly ? handleExitPreview : undefined}
        onStart={handleStart}
        readonly={readonly}
        test={test}
        trail={trail}
      />
    );
  }

  if (state === "taking" || state === "submitting") {
    return (
      <TestTakingScreen
        test={test}
        answers={answers}
        currentIndex={currentIndex}
        onAnswer={handleAnswer}
        onClassHome={() => router.push(classHref)}
        onExitPreview={readonly ? handleExitPreview : undefined}
        onNavigate={handleNavigate}
        onSubmit={handleSubmit}
        isSubmitting={state === "submitting"}
        readonly={readonly}
        trail={trail}
      />
    );
  }

  if (state === "results" && effectiveResponse) {
    return (
      <TestResultsScreen
        test={test}
        response={effectiveResponse}
        onBackToWeek={weekId ? () => router.push(weekHref) : undefined}
        onClassHome={() => router.push(classHref)}
        onRetry={handleRetry}
        isAlreadyPassed={isAlreadyPassed}
        trail={trail}
      />
    );
  }

  return null;
}
