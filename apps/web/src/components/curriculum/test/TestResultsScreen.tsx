"use client";

import { useEffect, useState } from "react";
import { playUnlock } from "@/lib/sound";
import {
  CheckCircle2,
  Home,
  RotateCcw,
  Shield,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import { Button, Flex, Text } from "@instructure/ui";
import { MarkdownContent } from "@/components/curriculum/shared/markdown-content";
import {
  AssessmentOptionReviewRow,
  AssessmentPage,
  AssessmentResultSummary,
  AssessmentReviewCard,
  AssessmentStatGrid,
  AssessmentTopBar,
  getAssessmentOptionLabel,
  type AssessmentTrailItem,
} from "@/components/curriculum/assessment";
import type { TestDetail, TestSubmitResponse } from "@/lib/curriculum/types";

interface TestResultsScreenProps {
  isAlreadyPassed?: boolean;
  onBackToWeek?: () => void;
  onClassHome: () => void;
  onRetry: () => void;
  response: TestSubmitResponse;
  test: TestDetail;
  trail: AssessmentTrailItem[];
}

export function TestResultsScreen({
  isAlreadyPassed = false,
  onBackToWeek,
  onClassHome,
  onRetry,
  response,
  test,
  trail,
}: TestResultsScreenProps) {
  const [showReview, setShowReview] = useState(false);
  const { attemptNumber, attemptsRemaining, passed, percentage, results, score, total } =
    response;

  useEffect(() => {
    if (passed && !isAlreadyPassed) playUnlock();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hasReviewData = results.length > 0;
  const canRetake = attemptsRemaining > 0 && !passed;

  return (
    <AssessmentPage width="wide">
      <AssessmentTopBar
        trail={trail}
        action={
          <Button
            color="secondary"
            size="small"
            onClick={onClassHome}
            renderIcon={<Home className="size-4" aria-hidden />}
          >
            Class Home
          </Button>
        }
      />

      <AssessmentResultSummary
        tone={passed ? "success" : "danger"}
        status={passed ? "Passed" : "Not passed"}
        score={`${percentage}%`}
        detail={
          isAlreadyPassed
            ? `Best score across ${test.attemptsTaken} ${test.attemptsTaken === 1 ? "attempt" : "attempts"}`
            : `${score} / ${total} correct - attempt ${attemptNumber} of ${test.maxAttempts}`
        }
        icon={
          passed ? (
            <Trophy className="size-8 text-emerald-600" aria-hidden />
          ) : (
            <XCircle className="size-8 text-rose-600" aria-hidden />
          )
        }
        actions={
          <>
            {canRetake ? (
              <Button
                color="primary"
                onClick={onRetry}
                renderIcon={<RotateCcw className="size-4" aria-hidden />}
              >
                Retry Test
              </Button>
            ) : null}
            {hasReviewData ? (
              <Button
                color="secondary"
                onClick={() => setShowReview((visible) => !visible)}
              >
                {showReview ? "Hide Review" : "Review Answers"}
              </Button>
            ) : null}
            {onBackToWeek ? (
              <Button color="secondary" onClick={onBackToWeek}>
                Back to Week
              </Button>
            ) : null}
          </>
        }
      >
        {passed ? (
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-white/90 px-4 py-3 text-sm font-semibold text-emerald-700">
            <CheckCircle2 className="size-4" aria-hidden />
            The next unit is now unlocked.
          </div>
        ) : null}
        {!passed && attemptsRemaining === 0 ? (
          <Text size="small" color="primary-inverse" as="p">
            You&apos;ve used all your attempts. Contact your teacher for assistance.
          </Text>
        ) : null}
        {!passed && attemptsRemaining > 0 ? (
          <Text size="small" color="primary-inverse" as="p">
            {attemptsRemaining} {attemptsRemaining === 1 ? "attempt" : "attempts"} remaining.
          </Text>
        ) : null}
      </AssessmentResultSummary>

      <AssessmentStatGrid
        items={[
          {
            label: "Score",
            value: `${percentage}%`,
            icon: <Target className="size-4" aria-hidden />,
          },
          {
            label: "Passing threshold",
            value: `${test.passingScore}%`,
            icon: <Shield className="size-4" aria-hidden />,
          },
          {
            label: isAlreadyPassed ? "Best score" : "Attempt",
            value: isAlreadyPassed
              ? `${test.bestScore ?? percentage}%`
              : `${attemptNumber} of ${test.maxAttempts}`,
            icon: <Trophy className="size-4" aria-hidden />,
          },
        ]}
      />

      {showReview ? (
        <Flex direction="column" gap="small">
          <Flex.Item>
            <Text
              as="h2"
              size="x-small"
              weight="bold"
              transform="uppercase"
              letterSpacing="expanded"
              color="secondary"
            >
              Answer Review
            </Text>
          </Flex.Item>
          {test.questions.map((question, questionIndex) => {
            const result = results.find((item) => item.questionId === question.id);
            if (!result) return null;

            return (
              <Flex.Item key={question.id}>
                <AssessmentReviewCard
                  questionNumber={questionIndex + 1}
                  isCorrect={result.isCorrect}
                  options={question.options.map((option, optionIndex) => {
                    const isSelected = result.selectedOptionId === option.id;
                    const isCorrectOption = result.correctOptionId === option.id;

                    return (
                      <AssessmentOptionReviewRow
                        key={option.id}
                        label={getAssessmentOptionLabel(optionIndex)}
                        tone={isCorrectOption ? "success" : isSelected ? "danger" : "neutral"}
                        showCorrectIcon={isCorrectOption}
                        showIncorrectIcon={isSelected && !isCorrectOption}
                      >
                        <MarkdownContent>{option.text}</MarkdownContent>
                      </AssessmentOptionReviewRow>
                    );
                  })}
                  explanation={
                    result.explanation ? (
                      <MarkdownContent>{result.explanation}</MarkdownContent>
                    ) : undefined
                  }
                >
                  <MarkdownContent>{question.questionText}</MarkdownContent>
                </AssessmentReviewCard>
              </Flex.Item>
            );
          })}
        </Flex>
      ) : null}
    </AssessmentPage>
  );
}
