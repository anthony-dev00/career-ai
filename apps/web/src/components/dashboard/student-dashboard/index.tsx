"use client";

import { View } from "@instructure/ui";
import type { StudentDashboardProps } from "@/lib/dashboard/new-dashboard-types";
import { DashboardHeader } from "./dashboard-header";
import { MetricCards } from "./metric-cards";
import { InterviewTrendChart } from "./interview-trend-chart";
import { SkillsRadarChart } from "./skills-radar-chart";
import { SkillScoresList } from "./skill-scores-list";
import { WeeklyGoalTracker } from "./weekly-goal-tracker";
import { PerformanceTrendChart } from "./performance-trend-chart";
import { InterviewTypeDonut } from "./interview-type-donut";
import { ActivityHeatmap } from "./activity-heatmap";
import { RecentSessionsList } from "./recent-sessions-list";
import { MotivationalCard } from "./motivational-card";
import { PathwayCard } from "@/components/dashboard/new-dashboard/pathway-card";

export function StudentDashboard(props: StudentDashboardProps) {
  const {
    firstName,
    stats,
    careerPath,
    pathway,
    activities,
    interviewWeeklyScores,
    interviewSkillScores,
    interviewTypeStats,
    activityByDay,
    weeklyGoals,
    latestCvSessionId,
    todayTarget,
  } = props;

  const recentSessions = activities.slice(0, 7);

  return (
    <View
      as="div"
      background="secondary"
      padding="medium"
      minHeight="100vh"
    >
      <View as="div" display="block">
        {/* Row 1: Greeting + action buttons */}
        <DashboardHeader
          firstName={firstName}
          stats={stats}
          weeklyGoals={weeklyGoals}
          latestCvSessionId={latestCvSessionId}
          todayTargetHref={todayTarget.ctaHref}
          todayTargetCtaLabel={todayTarget.ctaLabel}
          interviewSkillScores={interviewSkillScores}
        />

        {/* Row 2: Next Up + 3 metric cards — equal 4-column grid */}
        <View as="div" margin="medium 0 0 0">
          <MetricCards
            stats={stats}
            careerPath={careerPath}
            activities={activities}
            todayTarget={todayTarget}
          />
        </View>

        {/* Career readiness pathway checklist — hidden once all steps are done */}
        {pathway.completedCount < pathway.totalCount && (
          <View as="div" margin="medium 0 0 0">
            <PathwayCard pathway={pathway} />
          </View>
        )}

        {/* Row 3: Line chart + Radar + Skill scores */}
        <View as="div" margin="medium 0 0 0">
          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-5">
            <div className="flex h-full flex-col lg:col-span-2">
              <InterviewTrendChart weeklyScores={interviewWeeklyScores} />
            </div>
            <div className="flex h-full flex-col lg:col-span-2">
              <SkillsRadarChart skillScores={interviewSkillScores} />
            </div>
            <div className="flex h-full flex-col lg:col-span-1">
              <SkillScoresList skillScores={interviewSkillScores} />
            </div>
          </div>
        </View>

        {/* Row 4: Weekly goals + Bar chart + Donut */}
        <View as="div" margin="medium 0 0 0">
          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-5">
            <div className="flex h-full flex-col lg:col-span-1">
              <WeeklyGoalTracker goals={weeklyGoals} />
            </div>
            <div className="flex h-full flex-col lg:col-span-2">
              <PerformanceTrendChart weeklyScores={interviewWeeklyScores} />
            </div>
            <div className="flex h-full flex-col lg:col-span-2">
              <InterviewTypeDonut
                typeStats={interviewTypeStats}
                avgScore={stats.avgInterviewScore}
              />
            </div>
          </div>
        </View>

        {/* Row 5: Heatmap + Recent sessions + Motivation */}
        <View as="div" margin="medium 0 0 0">
          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-5">
            <div className="flex h-full flex-col lg:col-span-2">
              <ActivityHeatmap activityByDay={activityByDay} />
            </div>
            <div className="flex h-full flex-col lg:col-span-2">
              <RecentSessionsList activities={recentSessions} />
            </div>
            <div className="flex h-full flex-col lg:col-span-1">
              <MotivationalCard
                completedGoals={weeklyGoals.filter((g) => g.completed).length}
                totalGoals={weeklyGoals.length}
              />
            </div>
          </div>
        </View>
      </View>
    </View>
  );
}
