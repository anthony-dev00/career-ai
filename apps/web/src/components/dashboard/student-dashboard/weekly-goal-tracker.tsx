"use client";

import { Flex, Text, View } from "@instructure/ui";
import type { WeeklyGoal } from "@/lib/dashboard/new-dashboard-types";

interface WeeklyGoalTrackerProps {
  goals: WeeklyGoal[];
}

export function WeeklyGoalTracker({ goals }: WeeklyGoalTrackerProps) {
  const completed = goals.filter((g) => g.completed).length;

  return (
    <View
      as="div"
      background="primary"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      padding="medium"
      shadow="resting"
      height="100%"
    >
      <Flex direction="column" height="100%">
        <Flex.Item>
          <Flex direction="row" alignItems="center" justifyItems="space-between">
            <Flex.Item>
              <Text size="small" weight="bold">
                Weekly Goal Progress
              </Text>
            </Flex.Item>
            <Flex.Item>
              <Text size="x-small" color="secondary">
                {completed} of {goals.length} completed
              </Text>
            </Flex.Item>
          </Flex>
        </Flex.Item>

        {/* Step tracker — circles + connector + labels */}
        <Flex.Item shouldGrow shouldShrink>
          <View as="div" margin="medium 0 0 0">
            <div className="relative flex items-center justify-between">
              {/* Connecting line sits exactly at the vertical centre of the circles */}
              <div
                className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-neutral-200"
                aria-hidden="true"
              />

              {goals.map((goal, i) => (
                <div
                  key={i}
                  className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full shadow-sm ring-2 transition-colors ${
                    goal.completed
                      ? "bg-emerald-500 ring-emerald-500"
                      : "bg-white ring-neutral-200"
                  }`}
                >
                  {goal.completed ? (
                    <svg
                      className="h-4 w-4 text-white"
                      viewBox="0 0 16 16"
                      fill="none"
                    >
                      <path
                        d="M3 8l3.5 3.5L13 5"
                        stroke="currentColor"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-neutral-300" />
                  )}
                </div>
              ))}
            </div>

            {/* Label row */}
            <div className="mt-3 flex justify-between">
              {goals.map((goal, i) => (
                <div key={i} className="flex w-[22%] flex-col items-center">
                  <Text size="x-small" color="secondary">
                    {goal.label}
                  </Text>
                </div>
              ))}
            </div>
          </View>
        </Flex.Item>
      </Flex>
    </View>
  );
}
