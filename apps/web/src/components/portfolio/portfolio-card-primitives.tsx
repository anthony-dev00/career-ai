"use client";

import type { ElementType, ReactNode } from "react";
import { View, Flex, Heading, Text } from "@instructure/ui";

export function PortfolioCard({ children }: { children: ReactNode }) {
  return (
    <View
      as="div"
      display="block"
      background="primary"
      borderRadius="large"
      borderWidth="small"
      shadow="resting"
      className="overflow-hidden"
    >
      {children}
    </View>
  );
}

export function PortfolioCardHeading({
  icon: Icon,
  title,
  description,
  badge,
}: {
  icon: ElementType;
  title: string;
  description?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <View as="div" display="block" background="secondary" padding="small medium" borderWidth="0 0 small 0">
      <Flex gap="small" alignItems="center">
        <Flex.Item>
          <div
            style={{
              padding: 8,
              borderRadius: 8,
              background: "rgba(7,112,163,0.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon style={{ width: 20, height: 20, color: "#0770A3" }} />
          </div>
        </Flex.Item>
        <Flex.Item shouldGrow>
          <Heading level="h3" as="h2" margin="0">
            {title}
          </Heading>
          {description && (
            <Text size="small" color="secondary">
              {description}
            </Text>
          )}
        </Flex.Item>
        {badge && <Flex.Item>{badge}</Flex.Item>}
      </Flex>
    </View>
  );
}

// Alias kept so existing imports of DashboardCardHeading require no change.
export { PortfolioCardHeading as DashboardCardHeading };
