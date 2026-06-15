import React from "react";
import {
  CheckCircle2,
  CheckSquare,
  Circle,
  Sparkles,
} from "lucide-react";

import {
  Flex,
  Heading,
  Pill,
  Text,
  View,
} from "@instructure/ui";

import type {
  BudgetWarningEvent,
  HintEvent,
  InteractionSceneObjective,
} from "@/types/interactions";

import type { ObjectiveProgress } from "../types";

interface ObjectivesPanelProps {
  objectives: InteractionSceneObjective[];
  objectiveState: ObjectiveProgress;
  budgetWarning: BudgetWarningEvent | null;
  hint: HintEvent | null;
}

/**
 * Live objectives sidebar (desktop) / horizontal strip (mobile). Built
 * on InstUI primitives — `Heading`/`Text`/`Pill`/`View`/`Flex` — so the
 * tone (canvas neutral surface, brand emerald for progress) is theme-
 * driven, and the scroll behaviour is owned by a single overflow-y-auto
 * wrapper.
 */
export function ObjectivesPanel({
  objectives,
  objectiveState,
  budgetWarning: _budgetWarning,
  hint: _hint,
}: ObjectivesPanelProps) {
  const items = objectives.map((objective) => {
    const key = objective.id ?? objective.label;
    const state = objectiveState[key]?.status ?? "pending";
    return { objective, key, state };
  });

  return (
    <>
      {/* Mobile: horizontal scrollable strip */}
      <View
        as="div"
        display="block"
        margin="0"
        padding="0"
        textAlign="start"
      >
        <div className="flex w-full flex-col gap-2 lg:hidden">
          <Flex alignItems="center" gap="x-small">
            <CheckSquare className="h-4 w-4 text-slate-500" aria-hidden />
            <Text
              transform="uppercase"
              weight="bold"
              size="x-small"
              color="secondary"
            >
              Objectives
            </Text>
          </Flex>
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
            {items.map(({ objective, key, state }) => {
              const isCompleted = state === "completed";
              const isInProgress = state === "in_progress";
              const Icon = isCompleted
                ? CheckCircle2
                : isInProgress
                  ? Sparkles
                  : Circle;
              const iconClass = isCompleted
                ? "text-emerald-500"
                : isInProgress
                  ? "text-emerald-400 fill-emerald-50"
                  : "text-slate-300";
              return (
                <View
                  key={key}
                  as="div"
                  display="inline-block"
                  background="primary"
                  borderRadius="medium"
                  borderWidth="small"
                  borderColor="primary"
                  padding="x-small small"
                  shadow="resting"
                >
                  <div className="flex w-[200px] items-center gap-2">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${iconClass}`}
                      aria-hidden
                    />
                    <Text
                      size="small"
                      weight={isCompleted ? "normal" : "bold"}
                      color={isCompleted ? "secondary" : "primary"}
                      wrap="break-word"
                    >
                      {objective.label}
                    </Text>
                  </div>
                </View>
              );
            })}
          </div>
        </div>
      </View>

      {/* Desktop: full sidebar */}
      <aside className="hidden h-full w-72 min-w-[264px] max-w-[296px] shrink-0 lg:flex">
        <View
          as="div"
          display="block"
          width="100%"
          height="100%"
          borderWidth="0 small 0 0"
          borderColor="primary"
          padding="0 small 0 0"
          overflowY="auto"
        >
          <Flex alignItems="center" gap="x-small" margin="0 0 small 0">
            <Flex.Item shouldShrink={false}>
              <CheckSquare className="h-4 w-4 text-slate-500" aria-hidden />
            </Flex.Item>
            <Flex.Item shouldGrow shouldShrink>
              <Heading
                level="h2"
                variant="titleCardMini"
                color="secondary"
              >
                <Text transform="uppercase" size="x-small" weight="bold">
                  Objectives
                </Text>
              </Heading>
            </Flex.Item>
          </Flex>
          <Flex direction="column" gap="x-small" alignItems="stretch">
            {items.map(({ objective, key, state }) => {
              const isCompleted = state === "completed";
              const isInProgress = state === "in_progress";
              const Icon = isCompleted
                ? CheckCircle2
                : isInProgress
                  ? Sparkles
                  : Circle;
              const iconClass = isCompleted
                ? "text-emerald-500"
                : isInProgress
                  ? "text-emerald-400 fill-emerald-50"
                  : "text-slate-300";
              return (
                <Flex.Item key={key}>
                  <View
                    as="div"
                    display="block"
                    background="primary"
                    borderRadius="medium"
                    borderWidth="small"
                    borderColor={isInProgress ? "brand" : "primary"}
                    padding="small"
                    shadow="resting"
                  >
                    <Flex alignItems="start" gap="small">
                      <Flex.Item shouldShrink={false}>
                        <Icon
                          className={`h-4 w-4 mt-0.5 shrink-0 ${iconClass}`}
                          aria-hidden
                        />
                      </Flex.Item>
                      <Flex.Item shouldGrow shouldShrink>
                        <Text
                          as="div"
                          size="small"
                          weight={isCompleted ? "normal" : "bold"}
                          color={isCompleted ? "secondary" : "primary"}
                          wrap="break-word"
                        >
                          {objective.label}
                        </Text>
                        {objective.description && !isCompleted ? (
                          <View as="div" margin="xx-small 0 0 0">
                            <Text size="x-small" color="secondary">
                              {objective.description}
                            </Text>
                          </View>
                        ) : null}
                        {isInProgress ? (
                          <View as="div" margin="xx-small 0 0 0">
                            <Pill color="primary">In progress</Pill>
                          </View>
                        ) : null}
                      </Flex.Item>
                    </Flex>
                  </View>
                </Flex.Item>
              );
            })}
          </Flex>
        </View>
      </aside>
    </>
  );
}
