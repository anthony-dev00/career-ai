"use client";

import { Home, RotateCcw, Trophy } from "lucide-react";
import { Button } from "@instructure/ui";
import { MarkdownContent } from "@/components/curriculum/shared/markdown-content";
import {
  AssessmentOptionReviewRow,
  AssessmentPage,
  AssessmentResultSummary,
  AssessmentReviewCard,
  AssessmentTopBar,
  DEFAULT_QUIZ_PASSING_PERCENT,
  getAssessmentOptionLabel,
  type AssessmentTrailItem,
} from "@/components/curriculum/assessment";
import type { QuestionResult, QuizDetail, QuizSubmitResponse } from "@/lib/curriculum/types";

interface QuizResultsScreenProps {
  onBackToWeek: () => void;
  onClassHome: () => void;
  onRetry: () => void;
  quiz: QuizDetail;
  results: QuizSubmitResponse;
  trail: AssessmentTrailItem[];
}

export function QuizResultsScreen({
  onBackToWeek,
  onClassHome,
  onRetry,
  quiz,
  results,
  trail,
}: QuizResultsScreenProps) {
  const isPassing = results.percentage >= DEFAULT_QUIZ_PASSING_PERCENT;
  const resultMap = new Map<string, QuestionResult>(
    results.results.map((result) => [result.questionId, result]),
  );

  return (
    <AssessmentPage width="wide">
      <AssessmentTopBar
        trail={trail}
        action={
          <Button
            color="secondary"
            size="small"
            onClick={onClassHome}
            renderIcon={<Home aria-hidden className="h-4 w-4" />}
          >
            Class Home
          </Button>
        }
      />

      <AssessmentResultSummary
        tone={isPassing ? "success" : "warning"}
        status={isPassing ? "Quiz complete" : "Practice recommended"}
        score={`${results.percentage}%`}
        detail={`${results.score} / ${results.total} correct`}
        icon={<Trophy className="h-8 w-8 text-blue-700" aria-hidden />}
        actions={
          <>
            <Button
              color="secondary"
              display="block"
              onClick={onRetry}
              renderIcon={<RotateCcw aria-hidden className="h-4 w-4" />}
            >
              Retry Quiz
            </Button>
            <Button color="primary" display="block" onClick={onBackToWeek}>
              Back to Week
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        {quiz.questions.map((question, questionIndex) => {
          const result = resultMap.get(question.id);
          if (!result) return null;

          return (
            <AssessmentReviewCard
              key={question.id}
              questionNumber={questionIndex + 1}
              isCorrect={result.isCorrect}
              options={question.options.map((option, optionIndex) => {
                const optionId = option.id || `${question.id}-opt-${optionIndex}`;
                const isSelected = result.selectedOptionId === optionId;
                const isCorrectOption = result.correctOptionId === optionId;

                return (
                  <AssessmentOptionReviewRow
                    key={optionId}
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
          );
        })}
      </div>
    </AssessmentPage>
  );
}
