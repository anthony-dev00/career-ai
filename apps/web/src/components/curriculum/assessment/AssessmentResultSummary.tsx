"use client";

import type { ReactNode } from "react";
import { Heading, Text, View } from "@instructure/ui";
import type { AssessmentTone } from "./types";

interface AssessmentResultSummaryProps {
  actions?: ReactNode;
  children?: ReactNode;
  detail: string;
  icon?: ReactNode;
  score: string;
  status: string;
  tone: AssessmentTone;
}

const TONE_TO_BACKGROUND: Record<
  AssessmentTone,
  "primary" | "primary-inverse" | "brand" | "warning" | "danger" | "alert" | "success"
> = {
  info: "brand",
  success: "success",
  warning: "warning",
  danger: "danger",
  neutral: "primary",
};

export function AssessmentResultSummary({
  actions,
  children,
  detail,
  icon,
  score,
  status,
  tone,
}: AssessmentResultSummaryProps) {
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
      textAlign="center"
    >
      <View as="div" background={TONE_TO_BACKGROUND[tone]} padding="large medium">
        {icon ? (
          <View
            as="div"
            display="inline-block"
            background="primary"
            borderRadius="medium"
            padding="small"
            margin="0 0 small 0"
          >
            {icon}
          </View>
        ) : null}
        <Text
          as="p"
          size="x-small"
          weight="bold"
          transform="uppercase"
          letterSpacing="expanded"
          color="primary-inverse"
        >
          {status}
        </Text>
        <Heading level="h1" as="p" margin="xx-small 0 0 0">
          {score}
        </Heading>
        <Text as="p" size="small" color="primary-inverse">
          {detail}
        </Text>
        {children ? (
          <View as="div" margin="medium 0 0 0">
            {children}
          </View>
        ) : null}
        {actions ? (
          <View as="div" margin="medium auto 0 auto" maxWidth="24rem">
            <div className="flex flex-col gap-3">{actions}</div>
          </View>
        ) : null}
      </View>
    </View>
  );
}
