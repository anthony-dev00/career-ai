"use client";

import type { ReactNode } from "react";
import { Alert, Flex, Text, View } from "@instructure/ui";
import type { AssessmentTone } from "./types";

interface AssessmentStatusBannerProps {
  action?: ReactNode;
  children?: ReactNode;
  icon?: ReactNode;
  title: string;
  tone?: AssessmentTone;
}

const TONE_TO_VARIANT: Record<
  AssessmentTone,
  "info" | "success" | "warning" | "error"
> = {
  info: "info",
  success: "success",
  warning: "warning",
  danger: "error",
  neutral: "info",
};

export function AssessmentStatusBanner({
  action,
  children,
  icon,
  title,
  tone = "info",
}: AssessmentStatusBannerProps) {
  return (
    <Alert variant={TONE_TO_VARIANT[tone]} margin="0" hasShadow={false}>
      <Flex
        direction="row"
        alignItems="center"
        justifyItems="space-between"
        gap="small"
        wrap="wrap"
      >
        <Flex.Item shouldGrow shouldShrink>
          <Flex direction="row" alignItems="start" gap="small">
            {icon ? (
              <Flex.Item>
                <View as="span" display="inline-block">
                  {icon}
                </View>
              </Flex.Item>
            ) : null}
            <Flex.Item shouldGrow shouldShrink>
              <Text weight="bold" as="p">
                {title}
              </Text>
              {children ? (
                <Text size="small" color="secondary" as="div">
                  {children}
                </Text>
              ) : null}
            </Flex.Item>
          </Flex>
        </Flex.Item>
        {action ? <Flex.Item>{action}</Flex.Item> : null}
      </Flex>
    </Alert>
  );
}
