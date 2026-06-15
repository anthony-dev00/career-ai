"use client";

import type { ReactNode } from "react";
import { Flex, Pill, Text, View } from "@instructure/ui";

interface AssessmentQuestionCardProps {
  children: ReactNode;
  footer?: ReactNode;
  options: ReactNode;
  questionNumber: number;
  teksCode?: string | null;
  totalQuestions: number;
}

export function AssessmentQuestionCard({
  children,
  footer,
  options,
  questionNumber,
  teksCode,
  totalQuestions,
}: AssessmentQuestionCardProps) {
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
        background="secondary"
        borderWidth="0 0 small 0"
        borderColor="secondary"
        padding="small medium"
      >
        <Flex direction="row" alignItems="center" justifyItems="space-between" gap="small" wrap="wrap">
          <Flex.Item>
            <Text size="small" weight="bold" color="secondary">
              Question {questionNumber} of {totalQuestions}
            </Text>
          </Flex.Item>
          {teksCode ? (
            <Flex.Item>
              <Pill>{teksCode}</Pill>
            </Flex.Item>
          ) : null}
        </Flex>
      </View>
      <View as="div" padding="medium">
        <div className="space-y-6">
          <Text size="medium" weight="bold" as="div">
            {children}
          </Text>
          <div role="radiogroup" className="space-y-3">
            {options}
          </div>
          {footer ? (
            <View
              as="div"
              borderWidth="small 0 0 0"
              borderColor="secondary"
              padding="small 0 0 0"
            >
              {footer}
            </View>
          ) : null}
        </div>
      </View>
    </View>
  );
}
