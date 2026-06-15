"use client";

import { Flex, Heading, Text, View } from "@instructure/ui";

interface MotivationalCardProps {
  completedGoals: number;
  totalGoals: number;
}

function getMessage(
  completed: number,
  total: number,
): { heading: string; body: string } {
  const ratio = total > 0 ? completed / total : 0;
  if (ratio === 1) {
    return {
      heading: "Goals crushed! 🏆",
      body: "You've completed all your weekly goals. Take a moment to celebrate before setting new ones!",
    };
  }
  if (ratio >= 0.5) {
    return {
      heading: "You've got this! 💪",
      body: "Keep practicing and stay consistent. Every session gets you closer to your goals.",
    };
  }
  if (ratio > 0) {
    return {
      heading: "Great start! 🌱",
      body: "You're making progress. A little practice every day adds up to big results over time.",
    };
  }
  return {
    heading: "Let's get started! 🚀",
    body: "Begin your first session today. Consistency is the key to building confidence.",
  };
}

export function MotivationalCard({
  completedGoals,
  totalGoals,
}: MotivationalCardProps) {
  const { heading, body } = getMessage(completedGoals, totalGoals);

  return (
    <View
      as="div"
      background="secondary"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      padding="medium"
      shadow="resting"
      height="100%"
    >
      <Flex
        direction="column"
        alignItems="center"
        justifyItems="center"
        height="100%"
        textAlign="center"
      >
        <Flex.Item>
          <View as="div" margin="0 0 small 0">
            <Text size="xx-large" as="p">
              🏆
            </Text>
          </View>
        </Flex.Item>
        <Flex.Item>
          <Heading level="h4" as="h3" margin="0">
            {heading}
          </Heading>
        </Flex.Item>
        <Flex.Item>
          <View as="div" margin="x-small 0 0 0">
            <Text size="small" color="secondary" as="p">
              {body}
            </Text>
          </View>
        </Flex.Item>
        {totalGoals > 0 ? (
          <Flex.Item>
            <View as="div" margin="small 0 0 0">
              <Text size="x-small" weight="bold" color="secondary">
                {completedGoals}/{totalGoals} goals this week
              </Text>
            </View>
          </Flex.Item>
        ) : null}
      </Flex>
    </View>
  );
}
