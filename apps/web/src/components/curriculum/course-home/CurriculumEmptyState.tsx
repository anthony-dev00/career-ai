"use client";

import type { ReactNode } from "react";
import { Flex, Heading, Text, View } from "@instructure/ui";

interface CurriculumEmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function CurriculumEmptyState({
  icon,
  title,
  description,
  action,
}: CurriculumEmptyStateProps) {
  return (
    <View
      as="div"
      background="primary"
      borderWidth="small"
      borderColor="secondary"
      borderRadius="medium"
      shadow="resting"
      padding="x-large medium"
      textAlign="center"
    >
      <Flex
        direction="column"
        alignItems="center"
        gap="x-small"
      >
        <View as="div" aria-hidden margin="0 0 x-small 0">
          <Text color="secondary">{icon}</Text>
        </View>
        <Heading level="h3" as="h3" margin="0">
          {title}
        </Heading>
        <Text size="small" color="secondary">
          {description}
        </Text>
        {action ? (
          <View as="div" margin="small 0 0 0">
            {action}
          </View>
        ) : null}
      </Flex>
    </View>
  );
}
