"use client";

import { ClipboardCheck, Eye, Home } from "lucide-react";
import { Button } from "@instructure/ui";
import { MarkdownContent } from "@/components/curriculum/shared/markdown-content";
import {
  AssessmentActionBar,
  AssessmentCompactQuestionNav,
  AssessmentHero,
  AssessmentOptionButton,
  AssessmentPage,
  AssessmentProgressPanel,
  AssessmentQuestionCard,
  AssessmentShell,
  AssessmentStatusBanner,
  AssessmentTopBar,
  getAssessmentOptionLabel,
  getAssessmentProgressPercent,
  type AssessmentQuestionNavItem,
  type AssessmentTrailItem,
} from "@/components/curriculum/assessment";
import type { QuizDetail } from "@/lib/curriculum/types";

interface QuizTakingScreenProps {
  answers: Record<string, string>;
  currentIndex: number;
  isSubmitting: boolean;
  onClassHome: () => void;
  onExitPreview: () => void;
  onJumpTo: (index: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onSelectOption: (optionId: string) => void;
  onSubmit: () => void;
  quiz: QuizDetail;
  readonly: boolean;
  submitError: string | null;
  trail: AssessmentTrailItem[];
}

export function QuizTakingScreen({
  answers,
  currentIndex,
  isSubmitting,
  onClassHome,
  onExitPreview,
  onJumpTo,
  onNext,
  onPrev,
  onSelectOption,
  onSubmit,
  quiz,
  readonly,
  submitError,
  trail,
}: QuizTakingScreenProps) {
  const totalQuestions = quiz.questions.length;
  const answeredCount = Object.keys(answers).length;
  const progressPercent = getAssessmentProgressPercent(answeredCount, totalQuestions);
  const currentQuestion = quiz.questions[currentIndex];
  const selectedOptionId = answers[currentQuestion.id] ?? null;
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === totalQuestions - 1;
  const allAnswered = answeredCount === totalQuestions;
  const navItems: AssessmentQuestionNavItem[] = quiz.questions.map((question, index) => ({
    id: question.id,
    label: `Question ${index + 1}`,
    isAnswered: Boolean(answers[question.id]),
    isCurrent: index === currentIndex,
  }));

  return (
    <AssessmentPage>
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

      {readonly ? (
        <AssessmentStatusBanner
          tone="warning"
          title="Student preview"
          icon={<Eye className="size-4" aria-hidden />}
          action={
            <Button color="secondary" size="small" onClick={onExitPreview}>
              Exit Preview
            </Button>
          }
        >
          Read-only view of the quiz-taking experience.
        </AssessmentStatusBanner>
      ) : null}

      <AssessmentHero
        eyebrow="Curriculum quiz"
        title={quiz.title}
        description={
          quiz.bestScore !== null
            ? `Best score: ${quiz.bestScore}%`
            : `${totalQuestions} questions`
        }
        icon={<ClipboardCheck className="size-5" aria-hidden />}
      />

      <AssessmentShell
        main={
          <>
            <AssessmentQuestionCard
              questionNumber={currentIndex + 1}
              totalQuestions={totalQuestions}
              teksCode={currentQuestion.teksCode}
              options={currentQuestion.options.map((option, optionIndex) => {
                const optionId =
                  option.id || `${currentQuestion.id}-opt-${optionIndex}`;

                return (
                  <AssessmentOptionButton
                    key={optionId}
                    index={optionIndex}
                    groupHasSelection={selectedOptionId !== null}
                    label={getAssessmentOptionLabel(optionIndex)}
                    isSelected={selectedOptionId === optionId}
                    disabled={isSubmitting}
                    onSelect={() => onSelectOption(optionId)}
                  >
                    <MarkdownContent>{option.text}</MarkdownContent>
                  </AssessmentOptionButton>
                );
              })}
            >
              <MarkdownContent>{currentQuestion.questionText}</MarkdownContent>
            </AssessmentQuestionCard>

            {submitError ? (
              <AssessmentStatusBanner tone="danger" title="Submission failed">
                {submitError}
              </AssessmentStatusBanner>
            ) : null}

            <AssessmentActionBar
              backDisabled={isFirst || isSubmitting}
              nextDisabled={(isLast && (readonly || !allAnswered)) || isSubmitting}
              nextLabel={isLast ? (readonly ? "Preview Only" : "Submit Quiz") : "Next"}
              onBack={onPrev}
              onNext={isLast ? onSubmit : onNext}
              showSubmit={isLast}
              submitting={isLast && isSubmitting}
            />
          </>
        }
        side={
          <AssessmentProgressPanel
            answeredCount={answeredCount}
            items={navItems}
            onJump={onJumpTo}
            onSubmit={!readonly && allAnswered ? onSubmit : undefined}
            progressPercent={progressPercent}
            submitDisabled={isSubmitting}
            submitLabel={isSubmitting ? "Submitting..." : "Submit Quiz"}
            totalQuestions={totalQuestions}
          />
        }
        compactNav={<AssessmentCompactQuestionNav items={navItems} onJump={onJumpTo} />}
      />
    </AssessmentPage>
  );
}
