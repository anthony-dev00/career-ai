"use client";

import type { ReactNode } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Flex, Text, View } from "@instructure/ui";

interface AssessmentReviewCardProps {
  children: ReactNode;
  explanation?: ReactNode;
  isCorrect: boolean;
  options: ReactNode;
  questionNumber: number;
}

export function AssessmentReviewCard({
  children,
  explanation,
  isCorrect,
  options,
  questionNumber,
}: AssessmentReviewCardProps) {
  return (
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
        background={isCorrect ? "success" : "danger"}
        borderWidth="0 0 small 0"
        borderColor={isCorrect ? "success" : "danger"}
        padding="small medium"
      >
        <Flex direction="row" alignItems="start" gap="small">
          <Flex.Item>
            {isCorrect ? (
              <CheckCircle2
                aria-hidden
                className="mt-0.5 h-5 w-5 text-white"
              />
            ) : (
              <XCircle aria-hidden className="mt-0.5 h-5 w-5 text-white" />
            )}
          </Flex.Item>
          <Flex.Item shouldGrow shouldShrink>
            <Text size="small" weight="bold" color="primary-inverse" as="p">
              Question {questionNumber}
            </Text>
            <Text size="small" weight="bold" color="primary-inverse" as="div">
              {children}
            </Text>
          </Flex.Item>
        </Flex>
      </View>
      <View as="div" padding="medium">
        <div className="space-y-3">
          {options}
          {explanation ? (
            <View
              as="div"
              background="secondary"
              borderRadius="medium"
              borderWidth="small"
              borderColor="primary"
              padding="small medium"
            >
              <Text size="small" as="div">
                {explanation}
              </Text>
            </View>
          ) : null}
        </div>
      </View>
    </View>
  );
}
