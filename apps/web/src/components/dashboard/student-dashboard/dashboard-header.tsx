"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { Button, Flex, Heading, Text, View } from "@instructure/ui";
import type {
  SkillScore,
  WeeklyGoal,
} from "@/lib/dashboard/new-dashboard-types";

interface DashboardHeaderProps {
  firstName: string;
  stats: {
    cvAnalyses: number;
    interviewSessions: number;
  };
  weeklyGoals: WeeklyGoal[];
  latestCvSessionId: string | null;
  todayTargetHref: string;
  todayTargetCtaLabel: string;
  interviewSkillScores: SkillScore[];
}

const SEMESTER_DEFS = [
  { season: "Winter", startMonth: 0, startDay: 15 },
  { season: "Spring", startMonth: 2, startDay: 1  },
  { season: "Summer", startMonth: 4, startDay: 25 },
  { season: "Fall",   startMonth: 7, startDay: 25 },
] as const;

function getCurrentSemester(): { season: string; start: Date } {
  const now = new Date();
  const year = now.getFullYear();
  const semesters = SEMESTER_DEFS.map((d) => ({
    season: d.season,
    start: new Date(year, d.startMonth, d.startDay),
  }));
  const current =
    semesters.filter((s) => s.start <= now)
      .sort((a, b) => b.start.getTime() - a.start.getTime())[0]
    ?? semesters[0];
  return current;
}

function getSeason(): string {
  return getCurrentSemester().season;
}

function getWeekNumber(): number {
  const now = new Date();
  const semesterStart = getCurrentSemester().start;
  const daysSinceStart = Math.floor(
    (now.getTime() - semesterStart.getTime()) / 86400000,
  );
  return Math.max(1, Math.ceil((daysSinceStart + 1) / 7));
}

function getSubtitle(
  goals: WeeklyGoal[],
  stats: DashboardHeaderProps["stats"],
  skillScores: SkillScore[],
): string {
  const completed = goals.filter((g) => g.completed).length;
  const total = goals.length;

  let text = `You've completed ${completed} of ${total} weekly career goals.`;

  if (stats.cvAnalyses > 0) {
    text += " Your resume is in good shape,";
  }

  if (stats.interviewSessions > 0 && skillScores.length > 0) {
    const weakest = [...skillScores].sort((a, b) => a.score - b.score)[0];
    if (weakest && weakest.score < 7.5) {
      text += ` but your ${weakest.skill} score dipped — let's work on that.`;
    } else {
      text += " keep pushing your scores higher!";
    }
  } else if (stats.cvAnalyses > 0) {
    text += " keep up the great work!";
  }

  return text;
}

export function DashboardHeader({
  firstName,
  stats,
  weeklyGoals,
  latestCvSessionId,
  todayTargetHref,
  todayTargetCtaLabel,
  interviewSkillScores,
}: DashboardHeaderProps) {
  const season = getSeason();
  const week = getWeekNumber();
  const subtitle = getSubtitle(weeklyGoals, stats, interviewSkillScores);
  const [isResetting, setIsResetting] = useState(false);

  const handleRestartTour = useCallback(async () => {
    setIsResetting(true);
    try {
      await fetch("/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: false }),
      });
      window.location.reload();
    } catch {
      setIsResetting(false);
    }
  }, []);

  return (
    <View as="div" display="block" data-tour="header">
      <Flex
        direction="row"
        alignItems="start"
        justifyItems="space-between"
        wrap="wrap"
        gap="small"
      >
        {/* Greeting */}
        <Flex.Item shouldGrow shouldShrink>
          <Text
            size="x-small"
            weight="bold"
            transform="uppercase"
            letterSpacing="expanded"
            color="secondary"
            as="p"
          >
            {season} {new Date().getFullYear()} &bull; Week {week}
          </Text>
          <Heading level="h1" as="h1" margin="xx-small 0 0 0">
            Welcome back,{" "}
            <Text size="x-large" weight="bold" color="brand">
              {firstName}
            </Text>{" "}
            👋
          </Heading>
          <View as="div" margin="xx-small 0 0 0">
            <Text size="small" color="secondary" as="p">
              {subtitle}
            </Text>
          </View>
        </Flex.Item>

        {/* Action buttons */}
        <Flex.Item>
          <Flex direction="row" gap="x-small" wrap="wrap">
            <Flex.Item>
              <Button
                color="secondary"
                onClick={handleRestartTour}
                interaction={isResetting ? "disabled" : "enabled"}
                renderIcon={<BookOpen size={16} aria-hidden />}
              >
                {isResetting ? "Loading..." : "Start Tutorial"}
              </Button>
            </Flex.Item>
            {latestCvSessionId ? (
              <Flex.Item>
                <Button as={Link} color="secondary" href={`/cv/${latestCvSessionId}`}>
                  View report
                </Button>
              </Flex.Item>
            ) : null}
            <Flex.Item>
              <Button
                as={Link}
                color="primary"
                href={todayTargetHref}
                data-tour="cta-start-journey"
              >
                {todayTargetCtaLabel}
              </Button>
            </Flex.Item>
          </Flex>
        </Flex.Item>
      </Flex>
    </View>
  );
}
