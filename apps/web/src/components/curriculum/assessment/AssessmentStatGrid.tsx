"use client";

import { Flex, Heading, Text, View } from "@instructure/ui";
import type { AssessmentStatItem } from "./types";

interface AssessmentStatGridProps {
  items: AssessmentStatItem[];
}

export function AssessmentStatGrid({ items }: AssessmentStatGridProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map((item) => (
        <View
          key={item.label}
          as="div"
          background="secondary"
          borderRadius="medium"
          borderWidth="small"
          borderColor="primary"
          padding="medium"
        >
          <Flex direction="row" alignItems="center" gap="x-small" margin="0 0 small 0">
            {item.icon ? <Flex.Item>{item.icon}</Flex.Item> : null}
            <Flex.Item>
              <Text
                size="x-small"
                weight="bold"
                transform="uppercase"
                letterSpacing="expanded"
                color="secondary"
              >
                {item.label}
              </Text>
            </Flex.Item>
          </Flex>
          <Heading level="h2" as="p" margin="0">
            {item.value}
          </Heading>
        </View>
      ))}
    </div>
  );
}
