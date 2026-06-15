"use client";

import type { ReactNode } from "react";
import { Flex, Heading, Text, View } from "@instructure/ui";

interface AssessmentHeroProps {
  children?: ReactNode;
  description?: string;
  eyebrow: string;
  icon?: ReactNode;
  title: string;
}

export function AssessmentHero({
  children,
  description,
  eyebrow,
  icon,
  title,
}: AssessmentHeroProps) {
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
        padding="medium"
      >
        <Flex direction="row" alignItems="start" gap="small">
          {icon ? (
            <Flex.Item>
              <View
                as="span"
                display="inline-block"
                background="brand"
                borderRadius="medium"
                padding="x-small"
              >
                {icon}
              </View>
            </Flex.Item>
          ) : null}
          <Flex.Item shouldGrow shouldShrink>
            <Text
              size="x-small"
              weight="bold"
              transform="uppercase"
              letterSpacing="expanded"
              color="brand"
              as="p"
            >
              {eyebrow}
            </Text>
            <Heading level="h1" as="h1" margin="xx-small 0 0 0">
              {title}
            </Heading>
            {description ? (
              <Text size="small" color="secondary" as="p">
                {description}
              </Text>
            ) : null}
          </Flex.Item>
        </Flex>
      </View>
      {children ? (
        <View as="div" padding="medium">
          {children}
        </View>
      ) : null}
    </View>
  );
}
