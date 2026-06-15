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
import type { TestDetail } from "@/lib/curriculum/types";

interface TestTakingScreenProps {
  answers: Record<string, string>;
  currentIndex: number;
  isSubmitting: boolean;
  onAnswer: (questionId: string, optionId: string) => void;
  onClassHome: () => void;
  onExitPreview?: () => void;
  onNavigate: (index: number) => void;
  onSubmit: () => void;
  readonly?: boolean;
  test: TestDetail;
  trail: AssessmentTrailItem[];
}

export function TestTakingScreen({
  answers,
  currentIndex,
  isSubmitting,
  onAnswer,
  onClassHome,
  onExitPreview,
  onNavigate,
  onSubmit,
  readonly = false,
  test,
  trail,
}: TestTakingScreenProps) {
  const totalQuestions = test.questions.length;
  const question = test.questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const progressPercent = getAssessmentProgressPercent(answeredCount, totalQuestions);
  const allAnswered = answeredCount === totalQuestions;
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === totalQuestions - 1;
  const navItems: AssessmentQuestionNavItem[] = test.questions.map((item, index) => ({
    id: item.id,
    label: `Question ${index + 1}`,
    isAnswered: Boolean(answers[item.id]),
    isCurrent: index === currentIndex,
  }));

  // Defensive guard: this test has no questions configured. Without it,
  // `question.teksCode` / `question.options` below would throw.
  if (totalQuestions === 0 || !question) {
    return (
      <AssessmentPage width="narrow">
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
        <AssessmentStatusBanner tone="neutral" title="No questions yet">
          This test has no questions configured. Contact your teacher.
        </AssessmentStatusBanner>
      </AssessmentPage>
    );
  }

  return (
    <AssessmentPage>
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

      {readonly ? (
        <AssessmentStatusBanner
          tone="warning"
          title="Student preview"
          icon={<Eye className="size-4" aria-hidden />}
          action={
            onExitPreview ? (
              <Button color="secondary" size="small" onClick={onExitPreview}>
                Exit Preview
              </Button>
            ) : undefined
          }
        >
          Read-only view of the test-taking experience. Submit is disabled.
        </AssessmentStatusBanner>
      ) : null}

      <AssessmentHero
        eyebrow="Unit test"
        title={test.title}
        description={`${answeredCount} of ${totalQuestions} answered · ${test.passingScore}% to pass`}
        icon={<ClipboardCheck className="size-5" aria-hidden />}
      />

      <AssessmentShell
        main={
          <>
            <AssessmentQuestionCard
              questionNumber={currentIndex + 1}
              totalQuestions={totalQuestions}
              teksCode={question.teksCode}
              options={question.options.map((option, optionIndex) => (
                <AssessmentOptionButton
                  key={option.id}
                  index={optionIndex}
                  groupHasSelection={Boolean(answers[question.id])}
                  label={getAssessmentOptionLabel(optionIndex)}
                  isSelected={answers[question.id] === option.id}
                  disabled={isSubmitting}
                  onSelect={() => onAnswer(question.id, option.id)}
                >
                  <MarkdownContent>{option.text}</MarkdownContent>
                </AssessmentOptionButton>
              ))}
            >
              <MarkdownContent>{question.questionText}</MarkdownContent>
            </AssessmentQuestionCard>

            <AssessmentActionBar
              backDisabled={isFirst || isSubmitting}
              nextDisabled={
                (isLast && (readonly || !allAnswered)) || isSubmitting
              }
              nextLabel={
                isLast ? (readonly ? "Preview Only" : "Submit Test") : "Next"
              }
              onBack={() => onNavigate(currentIndex - 1)}
              onNext={isLast ? onSubmit : () => onNavigate(currentIndex + 1)}
              showSubmit={isLast}
              submitting={isLast && isSubmitting}
            />
          </>
        }
        side={
          <AssessmentProgressPanel
            answeredCount={answeredCount}
            items={navItems}
            onJump={onNavigate}
            onSubmit={!readonly && allAnswered ? onSubmit : undefined}
            progressPercent={progressPercent}
            submitDisabled={isSubmitting}
            submitLabel={isSubmitting ? "Submitting..." : "Submit Test"}
            totalQuestions={totalQuestions}
          />
        }
        compactNav={<AssessmentCompactQuestionNav items={navItems} onJump={onNavigate} />}
      />
    </AssessmentPage>
  );
}
