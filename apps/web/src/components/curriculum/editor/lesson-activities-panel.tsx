"use client";

import { BookOpen, Clock, ArrowRight } from "lucide-react";
import { Flex, Heading, Text, View, Button as InstButton } from "@instructure/ui";
import type { LessonActivity } from "@/lib/curriculum/lesson-content-utils";
import type { ToolActivityConfig } from "@thorneai/types/curriculum";
import {
  WIDGET_ICONS,
  WIDGET_LABELS,
  TOOL_ICONS,
  TOOL_NAMES,
} from "@/components/curriculum/editor/elements/constants";

interface LessonActivitiesPanelProps {
  activities: LessonActivity[];
  toolActivityConfig: ToolActivityConfig | null;
  toolLabel: string;
  hasStandaloneJournal: boolean;
  reflectionPrompt: string | null;
  onNavigateTo: (domId: string) => void;
  isEasyRead: boolean;
  canvasPrimary: string;
}

interface ActivityCardProps {
  icon: React.ReactNode;
  title: string;
  badge?: string;
  duration?: number | null;
  onGo: () => void;
  isEasyRead: boolean;
  canvasPrimary: string;
}

function ActivityCard({
  icon,
  title,
  badge,
  duration,
  onGo,
  isEasyRead,
  canvasPrimary,
}: ActivityCardProps) {
  return (
    <View
      as="div"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="medium"
      margin="0 0 small 0"
      style={{
        borderRadius: 10,
        border: "1px solid #E5E7EB",
        background: "#fff",
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
      }}
    >
      <Flex alignItems="center" gap="small">
        <Flex.Item>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: isEasyRead ? "#EFF6FF" : "#F0F4FF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: canvasPrimary,
              flexShrink: 0,
            }}
          >
            {icon}
          </div>
        </Flex.Item>
        <Flex.Item shouldGrow shouldShrink style={{ minWidth: 0 }}>
          <Text weight="bold" size="medium" style={{ display: "block", color: "#111827" }}>
            {title}
          </Text>
          <Flex alignItems="center" gap="x-small" wrap="wrap" margin="xxx-small 0 0 0">
            {badge && (
              <Flex.Item>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 500,
                    color: "#6B7280",
                    background: "#F3F4F6",
                    borderRadius: 4,
                    padding: "2px 7px",
                  }}
                >
                  {badge}
                </span>
              </Flex.Item>
            )}
            {duration != null && duration > 0 && (
              <Flex.Item>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 500,
                    color: "#6B7280",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 3,
                  }}
                >
                  <Clock aria-hidden style={{ width: 11, height: 11 }} />
                  {duration} min
                </span>
              </Flex.Item>
            )}
          </Flex>
        </Flex.Item>
        <Flex.Item>
          <InstButton
            size="small"
            color="primary"
            withBackground={false}
            onClick={onGo}
            aria-label={`Go to ${title}`}
          >
            Go to
            <ArrowRight aria-hidden style={{ width: 13, height: 13, marginLeft: 4 }} />
          </InstButton>
        </Flex.Item>
      </Flex>
    </View>
  );
}

export function LessonActivitiesPanel({
  activities,
  toolActivityConfig,
  toolLabel,
  hasStandaloneJournal,
  reflectionPrompt,
  onNavigateTo,
  isEasyRead,
  canvasPrimary,
}: LessonActivitiesPanelProps) {
  const hasTool =
    toolActivityConfig != null && toolActivityConfig.toolType !== "NONE";
  const hasJournalEntry = hasStandaloneJournal && !!reflectionPrompt;
  const isEmpty = activities.length === 0 && !hasTool && !hasJournalEntry;

  const ToolIcon =
    hasTool && toolActivityConfig
      ? (TOOL_ICONS[toolActivityConfig.toolType] ?? BookOpen)
      : BookOpen;

  return (
    <View
      as="div"
      padding="medium large"
      maxWidth="860px"
      margin="0 auto"
      style={{ background: "transparent" }}
    >
      <Heading
        level="h2"
        margin="0 0 x-small 0"
        style={{ fontSize: isEasyRead ? 20 : 18, fontWeight: 700, color: "#111827" }}
      >
        Activities
      </Heading>
      <Text size="small" color="secondary" style={{ display: "block", marginBottom: 20 }}>
        {isEmpty
          ? "No activities have been added to this lesson yet."
          : "Click any activity to jump to it in the lesson."}
      </Text>

      {isEmpty && (
        <View
          as="div"
          padding="large"
          borderWidth="small"
          borderColor="primary"
          borderRadius="medium"
          textAlign="center"
          style={{
            borderRadius: 12,
            border: "1px dashed #D1D5DB",
            background: "#F9FAFB",
          }}
        >
          <Text color="secondary" size="medium">
            This lesson has no interactive activities configured.
          </Text>
        </View>
      )}

      {activities.map((activity) => {
        const WidgetIcon = activity.widgetType
          ? (WIDGET_ICONS[activity.widgetType] ?? BookOpen)
          : BookOpen;
        const widgetBadge = activity.widgetType
          ? (WIDGET_LABELS[activity.widgetType] ?? null)
          : null;
        return (
          <ActivityCard
            key={activity.domId}
            icon={<WidgetIcon aria-hidden style={{ width: 20, height: 20 }} />}
            title={activity.title}
            badge={widgetBadge ?? undefined}
            duration={activity.duration}
            onGo={() => onNavigateTo(activity.domId)}
            isEasyRead={isEasyRead}
            canvasPrimary={canvasPrimary}
          />
        );
      })}

      {hasTool && toolActivityConfig && (
        <ActivityCard
          icon={<ToolIcon aria-hidden style={{ width: 20, height: 20 }} />}
          title={toolLabel}
          badge={TOOL_NAMES[toolActivityConfig.toolType] ?? "Tool Activity"}
          onGo={() => onNavigateTo("lesson-tool-activity")}
          isEasyRead={isEasyRead}
          canvasPrimary={canvasPrimary}
        />
      )}

      {hasJournalEntry && (
        <ActivityCard
          icon={<BookOpen aria-hidden style={{ width: 20, height: 20 }} />}
          title="Reflection Journal"
          badge="Student Journal"
          onGo={() => onNavigateTo("lesson-standalone-journal")}
          isEasyRead={isEasyRead}
          canvasPrimary={canvasPrimary}
        />
      )}
    </View>
  );
}
