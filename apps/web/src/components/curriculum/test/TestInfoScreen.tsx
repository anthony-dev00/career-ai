"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Home,
  Info,
  RotateCcw,
  Shield,
  Trophy,
  XCircle,
} from "lucide-react";
import { Button, Flex, Heading, Text, View } from "@instructure/ui";
import {
  AssessmentHero,
  AssessmentPage,
  AssessmentStatGrid,
  AssessmentStatusBanner,
  AssessmentTopBar,
  type AssessmentTrailItem,
} from "@/components/curriculum/assessment";
import type { TestDetail } from "@/lib/curriculum/types";
import type { TestAttemptHistoryItem } from "./TestClient";

interface TestInfoScreenProps {
  attempts: TestAttemptHistoryItem[];
  onClassHome: () => void;
  onExitPreview?: () => void;
  onStart: () => void;
  readonly?: boolean;
  test: TestDetail;
  trail: AssessmentTrailItem[];
}

// Deterministic locale + UTC time zone so the SSR-rendered text matches
// the first client paint and we avoid React hydration mismatches on
// attempt history rows. Once we wire a user-locale preference we can
// switch to that — for now `en-US`/`UTC` matches the rest of the app.
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export function TestInfoScreen({
  attempts,
  onClassHome,
  onExitPreview,
  onStart,
  readonly = false,
  test,
  trail,
}: TestInfoScreenProps) {
  const attemptsRemaining = test.maxAttempts - test.attemptsTaken;
  const canRetake = attemptsRemaining > 0 && !test.hasPassed;
  const isLastAttempt = attemptsRemaining === 1;
  const noAttemptsLeft = attemptsRemaining <= 0;
  const hasHistory = !readonly && attempts.length > 0;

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
          Read-only view of the test info screen. Submissions are disabled.
        </AssessmentStatusBanner>
      ) : test.hasPassed ? (
        <AssessmentStatusBanner
          tone="success"
          title="You've passed this test"
          icon={<CheckCircle2 className="size-4" aria-hidden />}
        >
          Your best score is {test.bestScore ?? 0}%. Retakes aren&apos;t required.
        </AssessmentStatusBanner>
      ) : isLastAttempt ? (
        <AssessmentStatusBanner
          tone="warning"
          title="This is your last attempt"
          icon={<AlertTriangle className="size-4" aria-hidden />}
        >
          Review the unit before starting — passing requires {test.passingScore}%.
        </AssessmentStatusBanner>
      ) : noAttemptsLeft ? (
        <AssessmentStatusBanner
          tone="danger"
          title="No attempts remaining"
          icon={<XCircle className="size-4" aria-hidden />}
        >
          Contact your teacher for assistance.
        </AssessmentStatusBanner>
      ) : null}

      <AssessmentHero
        eyebrow="Unit test"
        title={test.title}
        description={`${test.questionCount} questions — answer all to submit.`}
        icon={<ClipboardCheck className="size-5" aria-hidden />}
      >
        <div className="space-y-6">
          <AssessmentStatGrid
            items={[
              {
                label: "Passing Score",
                value: `${test.passingScore}%`,
                icon: <Shield className="size-4" aria-hidden />,
              },
              {
                label: "Attempts",
                value: `${test.attemptsTaken} / ${test.maxAttempts}`,
                icon: <RotateCcw className="size-4" aria-hidden />,
              },
              {
                label: "Best Score",
                value: test.bestScore !== null ? `${test.bestScore}%` : "—",
                icon: <Trophy className="size-4" aria-hidden />,
              },
            ]}
          />

          <View
            as="div"
            background="secondary"
            borderRadius="medium"
            borderWidth="small"
            borderColor="primary"
            padding="small medium"
          >
            <Flex direction="row" alignItems="start" gap="x-small">
              <Flex.Item>
                <Info className="mt-0.5 size-4 shrink-0 text-blue-700" aria-hidden />
              </Flex.Item>
              <Flex.Item shouldGrow shouldShrink>
                <Text as="p" weight="bold" color="primary">
                  What to expect
                </Text>
                <View as="div" margin="xx-small 0 0 0">
                  <ul className="ml-4 list-disc space-y-0.5 text-sm leading-6 text-neutral-700">
                    <li>{test.questionCount} multiple-choice questions, no time limit.</li>
                    <li>
                      You can move between questions and change answers before submitting.
                    </li>
                    <li>
                      Passing requires <strong>{test.passingScore}%</strong> or higher.
                      Once passed, the next unit unlocks.
                    </li>
                    <li>
                      You have up to <strong>{test.maxAttempts}</strong>{" "}
                      {test.maxAttempts === 1 ? "attempt" : "attempts"} total.
                    </li>
                  </ul>
                </View>
              </Flex.Item>
            </Flex>
          </View>

          {readonly ? (
            <Button color="primary" size="large" onClick={onStart}>
              Preview Test
            </Button>
          ) : canRetake ? (
            <Button color="primary" size="large" onClick={onStart}>
              {hasHistory ? "Start Another Attempt" : "Start Test"}
            </Button>
          ) : (
            <View as="p" textAlign="center">
              <Text size="small" weight="bold" color="secondary">
                {test.hasPassed ? "You've already passed this test." : "No attempts remaining."}
              </Text>
            </View>
          )}
        </div>
      </AssessmentHero>

      {hasHistory ? (
        <View
          as="section"
          background="primary"
          borderRadius="medium"
          borderWidth="small"
          borderColor="primary"
          shadow="resting"
          overflowX="hidden"
          overflowY="hidden"
        >
          <View
            as="div"
            background="secondary"
            borderWidth="0 0 small 0"
            borderColor="secondary"
            padding="x-small medium"
          >
            <Flex direction="row" alignItems="center" justifyItems="space-between">
              <Flex.Item>
                <Heading level="h4" as="h2" margin="0">
                  Attempt history
                </Heading>
              </Flex.Item>
              <Flex.Item>
                <Text size="x-small" weight="bold" color="secondary">
                  {attempts.length} {attempts.length === 1 ? "attempt" : "attempts"}
                </Text>
              </Flex.Item>
            </Flex>
          </View>
          <ul className="divide-y divide-neutral-200">
            {attempts.map((attempt) => (
              <li
                key={attempt.attemptNumber}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-full border border-neutral-200 bg-neutral-50 text-sm font-semibold text-neutral-700">
                    {attempt.attemptNumber}
                  </span>
                  <div>
                    <Text as="p" size="small" weight="bold" color="primary">
                      Attempt {attempt.attemptNumber}
                    </Text>
                    <Text as="p" size="x-small" color="secondary">
                      {dateFormatter.format(new Date(attempt.submittedAt))}
                    </Text>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Text size="medium" weight="bold" color="primary">
                    <span className="tabular-nums">{attempt.score}%</span>
                  </Text>
                  <span
                    className={
                      attempt.passed
                        ? "inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"
                        : "inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700"
                    }
                  >
                    {attempt.passed ? (
                      <>
                        <CheckCircle2 className="size-3" aria-hidden /> Passed
                      </>
                    ) : (
                      <>
                        <XCircle className="size-3" aria-hidden /> Not passed
                      </>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </View>
      ) : null}
    </AssessmentPage>
  );
}
