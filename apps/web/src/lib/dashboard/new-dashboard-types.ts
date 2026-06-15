// Types for the new student dashboard

// ── Activity ──

export type ActivityType = "cv" | "speech" | "simulation" | "interview";

export interface ActivityItem {
  id: string;
  title: string;
  timestamp: string;
  type: ActivityType;
  status?: string;
  progressPct?: number; // 0-100, for in-progress items
}

// ── Career Path ──

export interface CareerPathInfo {
  cluster: string | null;
  role: string | null;
  completionPct: number;
}

// ── Pathway (the 6-step student journey spine) ──

export type PathwayStepKey =
  | "start_class"
  | "build_cv"
  | "analyze_cv"
  | "analyze_speech"
  | "work_simulation"
  | "interview";

export type PathwayStepStatus = "done" | "current" | "upcoming" | "reward";

// Per-step visual identity. Each functional step gets its own accent so the
// pathway reads as a journey of distinct stages, not a stack of grey rows.
export type PathwayAccent = "violet" | "teal" | "blue" | "pink" | "amber" | "green";

export interface PathwayStep {
  key: PathwayStepKey;
  index: number; // 1-based
  label: string;
  status: PathwayStepStatus;
  href: string;
  meta: string;
  accent: PathwayAccent;
  ctaLabel: string;
}

export interface PathwayInfo {
  steps: PathwayStep[];
  completedCount: number; // number of done steps among 1–6
  inProgressCount: number; // 1 when there's a current step, 0 otherwise
  toDoCount: number; // upcoming steps remaining
  totalCount: number; // 6 functional steps
  pct: number; // percent based on 1–6 progress
  currentIndex: number; // 1-based index of "current" step (1–6), or 7 when all done
  nextStep: PathwayStep; // the step the Up-next CTA points to
  nextTitle: string;
  nextCtaLabel: string;
}

// ── Coach Tip ──

export interface CoachTip {
  heading: string;
  body: string;
  ctaHref: string;
  ctaLabel: string;
}

// ── Credit Summary ──

export interface CreditSummary {
  balance: number;
  streak: number;
}

// ── Work Readiness ──

export type ReadinessState = "completed" | "in_progress" | "pending";

// Each readiness domain gets its own accent so the rollup reads as four
// distinct competencies instead of a list of grey bars.
export type ReadinessAccent = "teal" | "violet" | "blue" | "amber";

export interface WorkReadinessItem {
  label: string;
  state: ReadinessState;
  sessionCount: number;
  avgScore: number | null;
  pct: number | null; // 0-100 progress, or null when locked
  accent: ReadinessAccent;
  meta: string;
}

export interface WorkReadinessInfo {
  statusLabel: string;
  items: WorkReadinessItem[];
}

// ── Module card (Practice & Learn grid) ──

export interface ModuleCardInfo {
  module: ActivityType;
  href: string;
  sessionCount: number;
  avgScore: number | null;
}

// ── Today's Target ──

export interface TodayTargetInfo {
  practiceTitle: string;
  nextRecommendation: string;
  ctaLabel: string;
  ctaHref: string;
}

// ── Daily Goal ──

export interface DailyGoalInfo {
  pct: number; // 0-100
  label: string;
  bonusTp: number;
  ctaHref: string;
  ctaLabel: string;
}

// ── Banner at-a-glance stats ──

export interface BannerStats {
  streakDays: number;
  thornePoints: number;
  weeklySessions: number;
  bestScore: number | null; // 0-100, null when no scored sessions yet
}

// ── Chart / analytics data ──

export interface WeekScore {
  week: string;
  score: number | null;
  confidence: number | null;
}

export interface SkillScore {
  skill: string;
  score: number;
  color: string;
}

export interface InterviewTypeStat {
  type: string;
  pct: number;
  avgScore: number;
  color: string;
}

export interface ActivityDay {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface WeeklyGoal {
  label: string;
  completed: boolean;
}

// ── Extended props for the new student dashboard ──

export interface StudentDashboardProps extends NewDashboardProps {
  firstName: string;
  latestCvSessionId: string | null;
  interviewWeeklyScores: WeekScore[];
  interviewSkillScores: SkillScore[];
  interviewTypeStats: InterviewTypeStat[];
  activityByDay: ActivityDay[];
  weeklyGoals: WeeklyGoal[];
}

// ── Main props ──

export interface NewDashboardProps {
  userName: string;
  userImage: string | null;
  stats: {
    lessonsStarted: number;
    cvBuilderDrafts: number;
    cvAnalyses: number;
    speechSessions: number;
    simulationRuns: number;
    interviewSessions: number;
    avgCvScore: number;
    avgSpeechScore: number;
    avgSimulationScore: number | null;
    avgInterviewScore: number | null;
  };
  careerPath: CareerPathInfo;
  pathway: PathwayInfo;
  bannerStats: BannerStats;
  creditSummary: CreditSummary;
  todayTarget: TodayTargetInfo;
  dailyGoal: DailyGoalInfo;
  coachTip: CoachTip;
  workReadiness: WorkReadinessInfo;
  moduleCards: ModuleCardInfo[];
  activities: ActivityItem[];
}
