"use client";

import { Flex, Text, View } from "@instructure/ui";
import type { ActivityItem } from "@/lib/dashboard/new-dashboard-types";

interface RecentSessionsListProps {
  activities: ActivityItem[];
}

const TYPE_BADGE: Record<string, string> = {
  cv: "bg-purple-100 text-purple-700",
  speech: "bg-sky-100 text-sky-700",
  simulation: "bg-amber-100 text-amber-700",
  interview: "bg-blue-100 text-blue-700",
};

const TYPE_LABELS: Record<string, string> = {
  cv: "C",
  speech: "S",
  simulation: "W",
  interview: "I",
};

function timeAgo(timestamp: string): string {
  const diff = Date.now() - new Date(timestamp).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

function scoreToneClass(score: number | null | undefined): string {
  if (score === null || score === undefined) return "text-neutral-400";
  const s = score > 10 ? score / 10 : score; // normalise 0-100 to 0-10
  if (s >= 7) return "text-emerald-600";
  if (s >= 5) return "text-amber-500";
  return "text-red-500";
}

function formatScore(score: number | null | undefined): string {
  if (score === null || score === undefined) return "—";
  const s = score > 10 ? parseFloat((score / 10).toFixed(1)) : score;
  return s.toFixed(1);
}

export function RecentSessionsList({ activities }: RecentSessionsListProps) {
  const sevenDaysAgo = Date.now() - 7 * 86400000;
  const recent = activities
    .filter((a) => new Date(a.timestamp).getTime() >= sevenDaysAgo)
    .slice(0, 5);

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
      <Flex direction="row" alignItems="center" justifyItems="space-between" margin="0 0 small 0">
        <Flex.Item>
          <Text size="small" weight="bold">
            Recent Sessions
          </Text>
        </Flex.Item>
        <Flex.Item>
          <Text size="x-small" color="secondary">
            Last 7 days
          </Text>
        </Flex.Item>
      </Flex>

      {recent.length === 0 ? (
        <View as="div" padding="medium 0" textAlign="center">
          <Text size="small" color="secondary">
            No sessions this week yet
          </Text>
        </View>
      ) : (
        <Flex direction="column" gap="small">
          {recent.map((a) => (
            <Flex.Item key={a.id}>
              <Flex direction="row" alignItems="center" gap="small">
                <Flex.Item>
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${TYPE_BADGE[a.type] ?? "bg-neutral-100 text-neutral-600"}`}
                  >
                    {TYPE_LABELS[a.type] ?? a.type[0].toUpperCase()}
                  </div>
                </Flex.Item>
                <Flex.Item shouldGrow shouldShrink>
                  <Text size="x-small" weight="bold" as="p">
                    {a.title}
                  </Text>
                  <Text size="x-small" color="secondary" as="p">
                    {timeAgo(a.timestamp)}
                  </Text>
                </Flex.Item>
                <Flex.Item>
                  <span
                    className={`text-sm font-semibold ${scoreToneClass(a.progressPct)}`}
                  >
                    {formatScore(a.progressPct)}
                  </span>
                </Flex.Item>
              </Flex>
            </Flex.Item>
          ))}
        </Flex>
      )}
    </View>
  );
}
