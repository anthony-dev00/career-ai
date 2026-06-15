"use client";

import Link from "next/link";
import { Button, Flex, Heading, Text, View } from "@instructure/ui";
import type {
  ActivityItem,
  CareerPathInfo,
  TodayTargetInfo,
} from "@/lib/dashboard/new-dashboard-types";

interface MetricCardsProps {
  stats: {
    avgCvScore: number;
    avgInterviewScore: number | null;
    cvAnalyses: number;
    interviewSessions: number;
  };
  careerPath: CareerPathInfo;
  activities: ActivityItem[];
  todayTarget: TodayTargetInfo;
}

// ── Delta helper ──

function weekDelta(
  activities: ActivityItem[],
  type: ActivityItem["type"],
): { label: string; positive: boolean } | null {
  const now = Date.now();
  const DAY = 86400000;
  const thisWeek = activities.filter(
    (a) => now - new Date(a.timestamp).getTime() < 7 * DAY && a.type === type,
  ).length;
  const lastWeek = activities.filter(
    (a) =>
      now - new Date(a.timestamp).getTime() >= 7 * DAY &&
      now - new Date(a.timestamp).getTime() < 14 * DAY &&
      a.type === type,
  ).length;
  if (thisWeek === 0 && lastWeek === 0) return null;
  const diff = thisWeek - lastWeek;
  if (diff === 0) return null;
  return {
    label: `${diff > 0 ? "+" : ""}${diff} this week`,
    positive: diff > 0,
  };
}

// ── SVG icons ──

function CvIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-5 w-5"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
      />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-5 w-5"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z"
      />
    </svg>
  );
}

function PathwayIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-5 w-5"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z"
      />
    </svg>
  );
}

// ── Donut ring with inner icon ──

function DonutWithIcon({
  pct,
  color,
  trackColor = "#e2e8f0",
  icon,
}: {
  pct: number;
  color: string;
  trackColor?: string;
  icon: React.ReactNode;
}) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  const dash = (Math.min(pct, 100) / 100) * circ;
  return (
    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
      <svg
        width={56}
        height={56}
        viewBox="0 0 56 56"
        className="absolute inset-0"
      >
        <circle
          cx={28}
          cy={28}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={6}
        />
        <circle
          cx={28}
          cy={28}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeDasharray={`${dash} ${circ - dash}`}
          strokeLinecap="round"
          transform="rotate(-90 28 28)"
        />
      </svg>
      <span style={{ color }} className="relative z-10">
        {icon}
      </span>
    </div>
  );
}

// ── Pathway badge (solid circle, no ring) ──

function PathwayBadge({ icon }: { icon: React.ReactNode }) {
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
      {icon}
    </div>
  );
}

// ── Main component ──

export function MetricCards({
  stats,
  careerPath,
  activities,
  todayTarget,
}: MetricCardsProps) {
  const cvScore = Math.round(stats.avgCvScore);
  const interviewScore =
    stats.avgInterviewScore !== null
      ? (stats.avgInterviewScore / 10).toFixed(1)
      : "—";
  const pathwayPct = careerPath.completionPct;

  const cvDelta = weekDelta(activities, "cv");
  const interviewDelta = weekDelta(activities, "interview");

  return (
    <div
      className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4"
      data-tour="metric-cards"
    >
      {/* ── Next Up card ── */}
      <View
        as="div"
        background="primary-inverse"
        borderRadius="medium"
        borderWidth="small"
        borderColor="primary"
        padding="medium"
        shadow="resting"
        height="100%"
      >
        <Flex direction="column" justifyItems="space-between" height="100%">
          <Flex.Item shouldGrow shouldShrink>
            <Text
              size="x-small"
              weight="bold"
              transform="uppercase"
              letterSpacing="expanded"
              color="primary-inverse"
              as="p"
            >
              Next up &bull; Today
            </Text>
            <View as="div" margin="xx-small 0 0 0">
              <Text weight="bold" color="primary-inverse" as="p">
                {todayTarget.practiceTitle}
              </Text>
            </View>
            <View as="div" margin="xx-small 0 0 0">
              <Text size="x-small" color="primary-inverse" as="p">
                {todayTarget.nextRecommendation}
              </Text>
            </View>
          </Flex.Item>
          <Flex.Item>
            <View as="div" margin="small 0 0 0">
              <Button as={Link} color="primary" size="small" href={todayTarget.ctaHref}>
                Start now
              </Button>
            </View>
          </Flex.Item>
        </Flex>
      </View>

      {/* ── CV Match Score ── */}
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
        <Flex direction="row" alignItems="center" justifyItems="space-between" height="100%">
          <Flex.Item shouldGrow shouldShrink>
            <Text
              size="x-small"
              weight="bold"
              transform="uppercase"
              letterSpacing="expanded"
              color="secondary"
              as="p"
            >
              Resume Match Score
            </Text>
            <Heading level="h2" as="p" margin="xx-small 0 0 0">
              {cvScore}
              <Text size="medium" color="secondary">
                /100
              </Text>
            </Heading>
            {cvDelta ? (
              <Text
                size="x-small"
                weight="bold"
                color={cvDelta.positive ? "success" : "danger"}
                as="p"
              >
                {cvDelta.positive ? "▲" : "▼"}{" "}
                {cvDelta.label.replace("+", "").replace("-", "")}
              </Text>
            ) : null}
            {careerPath.role ? (
              <Text size="x-small" color="secondary" as="p">
                {careerPath.role} track
              </Text>
            ) : null}
          </Flex.Item>
          <Flex.Item>
            <DonutWithIcon pct={cvScore} color="#6366f1" icon={<CvIcon />} />
          </Flex.Item>
        </Flex>
      </View>

      {/* ── Avg Interview ── */}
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
        <Flex direction="row" alignItems="center" justifyItems="space-between" height="100%">
          <Flex.Item shouldGrow shouldShrink>
            <Text
              size="x-small"
              weight="bold"
              transform="uppercase"
              letterSpacing="expanded"
              color="secondary"
              as="p"
            >
              Avg. Interview
            </Text>
            <Heading level="h2" as="p" margin="xx-small 0 0 0">
              {interviewScore}
              <Text size="medium" color="secondary">
                /10
              </Text>
            </Heading>
            {interviewDelta ? (
              <Text
                size="x-small"
                weight="bold"
                color={interviewDelta.positive ? "success" : "danger"}
                as="p"
              >
                {interviewDelta.positive ? "▲" : "▼"}{" "}
                {interviewDelta.label.replace("+", "").replace("-", "")}
              </Text>
            ) : null}
            <Text size="x-small" color="secondary" as="p">
              {stats.interviewSessions} sessions &bull; last 30 days
            </Text>
          </Flex.Item>
          <Flex.Item>
            <DonutWithIcon
              pct={stats.avgInterviewScore !== null ? stats.avgInterviewScore : 0}
              color="#10b981"
              icon={<ChatIcon />}
            />
          </Flex.Item>
        </Flex>
      </View>

      {/* ── Pathway Progress ── */}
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
        <Flex direction="row" alignItems="center" justifyItems="space-between" height="100%">
          <Flex.Item shouldGrow shouldShrink>
            <Text
              size="x-small"
              weight="bold"
              transform="uppercase"
              letterSpacing="expanded"
              color="secondary"
              as="p"
            >
              Pathway Progress
            </Text>
            <Heading level="h2" as="p" margin="xx-small 0 0 0">
              {pathwayPct}
              <Text size="medium" color="secondary">
                {" "}
                %
              </Text>
            </Heading>
            <View as="div" margin="x-small 0 0 0">
              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-neutral-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${pathwayPct}%` }}
                />
              </div>
            </View>
            {careerPath.cluster ? (
              <View as="div" margin="x-small 0 0 0">
                <Text size="x-small" color="secondary" as="p">
                  {careerPath.cluster}
                </Text>
              </View>
            ) : null}
          </Flex.Item>
          <Flex.Item>
            <PathwayBadge icon={<PathwayIcon />} />
          </Flex.Item>
        </Flex>
      </View>
    </div>
  );
}
