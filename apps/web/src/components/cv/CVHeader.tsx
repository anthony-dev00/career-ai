"use client";

import React from "react";
import { Flex, Heading } from "@instructure/ui";
import { StartTutorialButton } from "@/components/tour/StartTutorialButton";

export interface CVHeaderProps {
  title: string;
  showTutorial?: boolean;
}

export function CVHeader({ title, showTutorial = true }: CVHeaderProps) {
  return (
    <Flex
      direction="row"
      alignItems="center"
      justifyItems="space-between"
      margin="0 0 medium 0"
      data-tour="cv-landing"
    >
      <Flex.Item shouldGrow shouldShrink>
        <Heading level="h1" as="h1" margin="0">
          {title}
        </Heading>
      </Flex.Item>
      {showTutorial ? (
        <Flex.Item>
          <StartTutorialButton moduleId="cv" />
        </Flex.Item>
      ) : null}
    </Flex>
  );
}
