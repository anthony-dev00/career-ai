"use client";

import { CheckCircle2, Circle, Target } from "lucide-react";
import { Button, Flex, Heading, ProgressBar, Text, View } from "@instructure/ui";
import { cn } from "@/lib/utils";
import type { AssessmentQuestionNavItem } from "./types";

interface AssessmentProgressPanelProps {
  answeredCount: number;
  items: AssessmentQuestionNavItem[];
  onJump: (index: number) => void;
  onSubmit?: () => void;
  progressPercent: number;
  submitDisabled?: boolean;
  submitLabel?: string;
  title?: string;
  totalQuestions: number;
}

export function AssessmentProgressPanel({
  answeredCount,
  items,
  onJump,
  onSubmit,
  progressPercent,
  submitDisabled = false,
  submitLabel = "Submit",
  title = "Questions",
  totalQuestions,
}: AssessmentProgressPanelProps) {
  return (
    <div className="sticky top-6 space-y-3">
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
          padding="x-small small"
        >
          <Flex direction="row" alignItems="center" gap="x-small">
            <Flex.Item>
              <Target aria-hidden className="h-4 w-4 text-blue-700" />
            </Flex.Item>
            <Flex.Item>
              <Heading level="h4" as="h2" margin="0">
                {title}
              </Heading>
            </Flex.Item>
          </Flex>
        </View>
        <View as="div" padding="xx-small">
          <div className="space-y-1.5">
            {items.map((item, index) => {
              const stateLabel = item.isCurrent
                ? "current"
                : item.isAnswered
                  ? "answered"
                  : "not answered";
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={item.isCurrent ? "step" : undefined}
                  aria-label={`${item.label}, ${stateLabel}`}
                  onClick={() => onJump(index)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400",
                    item.isCurrent
                      ? "bg-blue-50 font-semibold text-blue-700"
                      : "text-neutral-700 hover:bg-neutral-50",
                  )}
                >
                  {item.isAnswered ? (
                    <CheckCircle2
                      aria-hidden
                      className="h-4 w-4 shrink-0 text-emerald-500"
                    />
                  ) : (
                    <Circle
                      aria-hidden
                      className="h-4 w-4 shrink-0 text-neutral-300"
                    />
                  )}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </View>
      </View>
      <View
        as="section"
        background="primary"
        borderRadius="medium"
        borderWidth="small"
        borderColor="primary"
        shadow="resting"
        padding="small"
      >
        <ProgressBar
          screenReaderLabel={`${answeredCount} of ${totalQuestions} questions answered`}
          valueNow={progressPercent}
          valueMax={100}
          size="x-small"
          meterColor={progressPercent === 100 ? "success" : "brand"}
        />
        <View as="div" textAlign="center" margin="x-small 0 0 0">
          <Text size="small" color="secondary">
            <Text weight="bold" color="primary">
              {answeredCount}
            </Text>{" "}
            of{" "}
            <Text weight="bold" color="primary">
              {totalQuestions}
            </Text>{" "}
            answered
          </Text>
        </View>
        {onSubmit ? (
          <View as="div" margin="small 0 0 0">
            <Button
              color="primary"
              display="block"
              onClick={onSubmit}
              interaction={submitDisabled ? "disabled" : "enabled"}
            >
              {submitLabel}
            </Button>
          </View>
        ) : null}
      </View>
    </div>
  );
}
