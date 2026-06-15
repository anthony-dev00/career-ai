"use client";

import type { ReactNode } from "react";
import { Breadcrumb, Flex } from "@instructure/ui";
import type { AssessmentTrailItem } from "./types";

interface AssessmentTopBarProps {
  action?: ReactNode;
  trail: AssessmentTrailItem[];
}

export function AssessmentTopBar({ action, trail }: AssessmentTopBarProps) {
  return (
    <Flex
      direction="row"
      alignItems="center"
      justifyItems="space-between"
      gap="small"
      wrap="wrap"
    >
      <Flex.Item shouldGrow shouldShrink>
        <Breadcrumb label="Assessment navigation" size="small">
          {trail.map((item, index) => {
            const isLast = index === trail.length - 1;
            const key = `${item.label}-${index}`;
            if (isLast || !item.onClick) {
              return (
                <Breadcrumb.Link key={key}>{item.label}</Breadcrumb.Link>
              );
            }
            return (
              <Breadcrumb.Link key={key} onClick={item.onClick}>
                {item.label}
              </Breadcrumb.Link>
            );
          })}
        </Breadcrumb>
      </Flex.Item>
      {action ? <Flex.Item>{action}</Flex.Item> : null}
    </Flex>
  );
}
