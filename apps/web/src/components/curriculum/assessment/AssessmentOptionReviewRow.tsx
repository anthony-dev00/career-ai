"use client";

import type { ReactNode } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Flex, Text, View } from "@instructure/ui";
import type { AssessmentTone } from "./types";

interface AssessmentOptionReviewRowProps {
  children: ReactNode;
  label: string;
  showCorrectIcon?: boolean;
  showIncorrectIcon?: boolean;
  tone?: AssessmentTone;
}

const TONE_TO_BACKGROUND: Record<
  AssessmentTone,
  "primary" | "secondary" | "success" | "warning" | "danger" | "brand"
> = {
  info: "brand",
  success: "success",
  warning: "warning",
  danger: "danger",
  neutral: "secondary",
};

export function AssessmentOptionReviewRow({
  children,
  label,
  showCorrectIcon = false,
  showIncorrectIcon = false,
  tone = "neutral",
}: AssessmentOptionReviewRowProps) {
  const useInverseText = tone === "info" || tone === "success" || tone === "danger";

  return (
    <View
      as="div"
      background={TONE_TO_BACKGROUND[tone]}
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      padding="x-small small"
    >
      <Flex direction="row" alignItems="start" gap="small">
        <Flex.Item>
          <span
            className={
              useInverseText
                ? "flex size-6 shrink-0 items-center justify-center rounded-full border border-white/60 text-xs font-semibold text-white"
                : "flex size-6 shrink-0 items-center justify-center rounded-full border border-neutral-400 text-xs font-semibold text-neutral-700"
            }
          >
            {label}
          </span>
        </Flex.Item>
        <Flex.Item shouldGrow shouldShrink>
          <Text size="small" color={useInverseText ? "primary-inverse" : "primary"} as="div">
            {children}
          </Text>
        </Flex.Item>
        {showCorrectIcon ? (
          <Flex.Item>
            <CheckCircle2
              aria-label="Correct answer"
              className={useInverseText ? "h-4 w-4 text-white" : "h-4 w-4 text-emerald-600"}
            />
          </Flex.Item>
        ) : null}
        {showIncorrectIcon ? (
          <Flex.Item>
            <XCircle
              aria-label="Incorrect answer"
              className={useInverseText ? "h-4 w-4 text-white" : "h-4 w-4 text-rose-600"}
            />
          </Flex.Item>
        ) : null}
      </Flex>
    </View>
  );
}
