import {
  computeSnapshotAverage,
  type ScoreAverages,
  type ScoreSnapshot,
} from "@/lib/interview-metrics";
import type {
  ActivityDay,
  ActivityItem,
  BannerStats,
  CareerPathInfo,
  CoachTip,
  CreditSummary,
  DailyGoalInfo,
  InterviewTypeStat,
  SkillScore,
  WeeklyGoal,
  WeekScore,
  ModuleCardInfo,
  NewDashboardProps,
  PathwayAccent,
  PathwayInfo,
  PathwayStep,
  PathwayStepKey,
  ReadinessAccent,
  ReadinessState,
  TodayTargetInfo,
  WorkReadinessInfo,
  WorkReadinessItem,
} from "./new-dashboard-types";

// ── Score helpers ──

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

// ── Streak ──

function toUtcDateKey(d: Date): string {
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
}

export function buildStreak(activities: ActivityItem[]): number {
  const today = new Date();
  // Normalize to UTC date keys so timestamps stored in UTC compare correctly
  // regardless of the user's local timezone.
  const activityDays = new Set(
    activities.map((a) => toUtcDateKey(new Date(a.timestamp))),
  );

  let streak = 0;
  for (let i = 0; i < 30; i++) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    if (activityDays.has(toUtcDateKey(d))) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

// ── Today's Target ──

type TodayTargetModule = "simulation" | "interview" | "speech" | "cv";

const TODAY_TARGET_PRIORITY: TodayTargetModule[] = [
  "simulation",
  "interview",
  "speech",
  "cv",
];

const TODAY_TARGET_META: Record<
  TodayTargetModule,
  { practiceTitle: string; href: string; ctaLabel: string }
> = {
  simulation: {
    practiceTitle: "Try a workplace simulation",
    href: "/simulations/new",
    ctaLabel: "Start Simulation",
  },
  interview: {
    practiceTitle: "Practice an interview question",
    href: "/interview/new",
    ctaLabel: "Start Interview",
  },
  speech: {
    practiceTitle: "Record a quick speech drill",
    href: "/speech/coach",
    ctaLabel: "Start Speech Coach",
  },
  cv: {
    practiceTitle: "Refine your résumé",
    href: "/cv/new",
    ctaLabel: "Start Resume Analysis",
  },
};

function getDayKey(timestamp: string): string | null {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function buildTodayTarget(activities: ActivityItem[]): TodayTargetInfo {
  const relevant = activities.filter((a) =>
    ["cv", "speech", "simulation", "interview"].includes(a.type),
  );

  const latestActivity = relevant
    .slice()
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    )[0];

  const latestDayKey = latestActivity
    ? getDayKey(latestActivity.timestamp)
    : null;

  const modulesDoneOnLastDay = new Set<TodayTargetModule>();

  if (latestDayKey) {
    relevant.forEach((a) => {
      if (getDayKey(a.timestamp) !== latestDayKey) return;
      if (a.type === "simulation") modulesDoneOnLastDay.add("simulation");
      if (a.type === "interview") modulesDoneOnLastDay.add("interview");
      if (a.type === "speech") modulesDoneOnLastDay.add("speech");
      if (a.type === "cv") modulesDoneOnLastDay.add("cv");
    });
  }

  const selectedModule =
    TODAY_TARGET_PRIORITY.find((m) => !modulesDoneOnLastDay.has(m)) ??
    TODAY_TARGET_PRIORITY[0];

  const nextModule =
    TODAY_TARGET_PRIORITY[
      (TODAY_TARGET_PRIORITY.indexOf(selectedModule) + 1) %
        TODAY_TARGET_PRIORITY.length
    ];

  const selected = TODAY_TARGET_META[selectedModule];
  const next = TODAY_TARGET_META[nextModule];

  return {
    practiceTitle: selected.practiceTitle,
    nextRecommendation: next.practiceTitle,
    ctaLabel: selected.ctaLabel,
    ctaHref: selected.href,
  };
}

// ── Daily Goal ──

export function buildDailyGoal(activities: ActivityItem[]): DailyGoalInfo {
  const today = new Date();
  // Use UTC date key (same helper as buildStreak) to avoid timezone off-by-one
  const todayKey = toUtcDateKey(today);

  const COMPLETED_STATUSES = new Set(["completed", "done"]);
  const todayActivities = activities.filter((a) => {
    if (toUtcDateKey(new Date(a.timestamp)) !== todayKey) return false;
    // Only count fully completed activities — not in-progress or processing
    return COMPLETED_STATUSES.has(String(a.status).toLowerCase().trim());
  });

  const hasPracticed = todayActivities.length > 0;
  const pct = hasPracticed ? 100 : 0;

  return {
    pct,
    label: "Complete 1 Practice Session",
    bonusTp: 100,
    ctaHref: hasPracticed ? "/dashboard" : "/simulations/new",
    ctaLabel: hasPracticed ? "Goal Complete" : "Start Practice",
  };
}

// ── Career Path heuristic ──

export function buildCareerPathHeuristic(data: {
  cvSessions: Array<{ cluster: string | null; role: string | null }>;
  interviewSessions: Array<{
    cluster: string | null;
    role: string | null;
  }>;
  stats: NewDashboardProps["stats"];
}): CareerPathInfo {
  // Pick the first session (by insertion order) that carries a cluster or role,
  // checking CV sessions then interview sessions.
  const sources = [...data.cvSessions, ...data.interviewSessions];
  const withRole = sources.find((s) => s.role || s.cluster);

  const totalModules = 4;
  const completedModules = [
    data.stats.cvAnalyses > 0,
    data.stats.speechSessions > 0,
    data.stats.interviewSessions > 0,
    data.stats.simulationRuns > 0,
  ].filter(Boolean).length;

  return {
    cluster: withRole?.cluster ?? null,
    role: withRole?.role ?? null,
    completionPct: Math.round((completedModules / totalModules) * 100),
  };
}

// ── Pathway (6-step student journey) ──

interface PathwayStepConfig {
  key: PathwayStepKey;
  label: string;
  href: string;
  ctaLabel: string;
  accent: PathwayAccent;
}

const PATHWAY_STEP_CONFIG: PathwayStepConfig[] = [
  { key: "start_class",    label: "Start class",       href: "/curriculum/browse", ctaLabel: "Go to class",        accent: "green" },
  { key: "build_cv",       label: "Build resume",       href: "/cv-builder/new",    ctaLabel: "Build resume",       accent: "violet" },
  { key: "analyze_cv",     label: "Analyze resume",     href: "/cv/new",            ctaLabel: "Analyse resume",     accent: "blue" },
  { key: "analyze_speech", label: "Analyze speech",     href: "/speech/coach",      ctaLabel: "Practice speech",    accent: "pink" },
  { key: "work_simulation",label: "Work simulation",    href: "/simulations/new",   ctaLabel: "Start simulation",   accent: "teal" },
  { key: "interview",      label: "Start interview",    href: "/interview/new",     ctaLabel: "Start interview",    accent: "amber" },
];

const PATHWAY_NEXT_TITLES: Record<PathwayStepKey, string> = {
  start_class:    "Start your first class to begin the journey",
  build_cv:       "Build your resume with the Resume Builder",
  analyze_cv:     "Upload your resume for instant AI analysis",
  analyze_speech: "Warm up with a Speech Coach drill",
  work_simulation:"Run a real-world work simulation scene",
  interview:      "Take a tailored AI mock interview",
};

export function buildPathway(
  stats: NewDashboardProps["stats"],
  _careerPath: CareerPathInfo,
): PathwayInfo {
  const completed: Record<PathwayStepKey, boolean> = {
    start_class:    stats.lessonsStarted > 0,
    build_cv:       stats.cvBuilderDrafts > 0,
    analyze_cv:     stats.cvAnalyses > 0,
    analyze_speech: stats.speechSessions > 0,
    work_simulation:stats.simulationRuns > 0,
    interview:      stats.interviewSessions > 0,
  };

  const description: Record<PathwayStepKey, string> = {
    start_class:    "Begin your first class lesson",
    build_cv:       "Create your resume with the Resume Builder",
    analyze_cv:     "Upload your resume — get instant analysis",
    analyze_speech: "5 drills with live feedback",
    work_simulation:"Practice real workplace scenarios",
    interview:      "Industry-tailored mock interview",
  };

  const achievement: Record<PathwayStepKey, string | null> = {
    start_class:
      stats.lessonsStarted > 0
        ? `${stats.lessonsStarted} ${stats.lessonsStarted === 1 ? "lesson" : "lessons"} started`
        : null,
    build_cv:
      stats.cvBuilderDrafts > 0
        ? `${stats.cvBuilderDrafts} ${stats.cvBuilderDrafts === 1 ? "draft" : "drafts"} created`
        : null,
    analyze_cv:
      stats.cvAnalyses > 0
        ? `${stats.cvAnalyses} ${stats.cvAnalyses === 1 ? "analysis" : "analyses"} completed${
            typeof stats.avgCvScore === "number" && stats.avgCvScore > 0
              ? ` · score ${Math.round(stats.avgCvScore)}`
              : ""
          }`
        : null,
    analyze_speech:
      stats.speechSessions > 0
        ? `${stats.speechSessions} ${stats.speechSessions === 1 ? "drill" : "drills"} completed`
        : null,
    work_simulation:
      stats.simulationRuns > 0
        ? `${stats.simulationRuns} ${stats.simulationRuns === 1 ? "scenario" : "scenarios"} completed${
            typeof stats.avgSimulationScore === "number" &&
            Number.isFinite(stats.avgSimulationScore)
              ? ` · score ${Math.round(stats.avgSimulationScore)}`
              : ""
          }`
        : null,
    interview:
      stats.interviewSessions > 0
        ? `${stats.interviewSessions} ${stats.interviewSessions === 1 ? "session" : "sessions"} completed${
            typeof stats.avgInterviewScore === "number" &&
            Number.isFinite(stats.avgInterviewScore)
              ? ` · score ${Math.round(stats.avgInterviewScore)}`
              : ""
          }`
        : null,
  };

  const meta = (key: PathwayStepKey, isDone: boolean): string =>
    isDone ? (achievement[key] ?? description[key]) : description[key];

  // All 6 steps are functional — no separate reward row.
  const functional = PATHWAY_STEP_CONFIG;
  const firstUnfinishedIdx = functional.findIndex((s) => !completed[s.key]);
  const allFunctionalDone = firstUnfinishedIdx === -1;
  const currentIndex = allFunctionalDone ? 7 : firstUnfinishedIdx + 1;

  const steps: PathwayStep[] = PATHWAY_STEP_CONFIG.map((cfg, i) => {
    const idx = i + 1;
    let status: PathwayStep["status"];
    if (completed[cfg.key]) {
      status = "done";
    } else if (idx === currentIndex) {
      status = "current";
    } else {
      status = "upcoming";
    }
    return {
      key: cfg.key,
      index: idx,
      label: cfg.label,
      status,
      href: cfg.href,
      meta: meta(cfg.key, status === "done"),
      accent: cfg.accent,
      ctaLabel: cfg.ctaLabel,
    };
  });

  const completedCount = functional.filter((s) => completed[s.key]).length;
  const totalCount = functional.length;
  const pct = Math.round((completedCount / totalCount) * 100);
  const inProgressCount = allFunctionalDone ? 0 : 1;
  const toDoCount = Math.max(0, totalCount - completedCount - inProgressCount);

  const nextStep =
    steps.find((s) => s.status === "current") ?? steps[steps.length - 1];
  const nextCfg =
    PATHWAY_STEP_CONFIG.find((c) => c.key === nextStep.key) ??
    PATHWAY_STEP_CONFIG[0];

  return {
    steps,
    completedCount,
    inProgressCount,
    toDoCount,
    totalCount,
    pct,
    currentIndex,
    nextStep,
    nextTitle: PATHWAY_NEXT_TITLES[nextStep.key],
    nextCtaLabel: nextCfg.ctaLabel,
  };
}

// ── Banner stats ──

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function buildBannerStats(
  activities: ActivityItem[],
  stats: NewDashboardProps["stats"],
  creditSummary: CreditSummary,
): BannerStats {
  const cutoff = Date.now() - SEVEN_DAYS_MS;
  const weeklySessions = activities.reduce((acc, a) => {
    const t = new Date(a.timestamp).getTime();
    return Number.isFinite(t) && t >= cutoff ? acc + 1 : acc;
  }, 0);

  const scores = [
    stats.avgCvScore,
    stats.avgSpeechScore,
    stats.avgSimulationScore,
    stats.avgInterviewScore,
  ].filter(
    (s): s is number => typeof s === "number" && Number.isFinite(s) && s > 0,
  );
  const bestScore = scores.length > 0 ? Math.round(Math.max(...scores)) : null;

  return {
    streakDays: creditSummary.streak,
    thornePoints: creditSummary.balance,
    weeklySessions,
    bestScore,
  };
}

// ── Coach Tip ──

const COACH_TIPS: CoachTip[] = [
  {
    heading: "Breathe Before Speaking",
    body: "Take one calm breath before you start speaking. It helps your mind slow down and your words come out more clearly.",
    ctaHref: "/speech/coach",
    ctaLabel: "Practice This",
  },
  {
    heading: "Slow Down Your Pace",
    body: "Speaking too fast makes it hard for others to follow. Try pausing between key points to let your message land.",
    ctaHref: "/speech/coach",
    ctaLabel: "Practice This",
  },
  {
    heading: "Structure Your Answers",
    body: "Use the STAR method (Situation, Task, Action, Result) to organize interview responses clearly and confidently.",
    ctaHref: "/interview/new",
    ctaLabel: "Start Interview",
  },
  {
    heading: "Tailor Your Resume",
    body: "Customize your resume for each role you apply to. Highlight the skills and experiences most relevant to the position.",
    ctaHref: "/cv/new",
    ctaLabel: "Analyse resume",
  },
  {
    heading: "Practice Active Listening",
    body: "In work simulations, listen carefully before responding. Understanding the situation fully leads to better decisions.",
    ctaHref: "/simulations/new",
    ctaLabel: "Start Simulation",
  },
];

export function buildCoachTip(
  stats: NewDashboardProps["stats"],
): CoachTip {
  // Pick tip based on weakest module
  const scores: Array<{ module: string; score: number; idx: number }> = [
    { module: "cv", score: stats.avgCvScore ?? 0, idx: 3 },
    { module: "speech", score: stats.avgSpeechScore ?? 0, idx: 0 },
    { module: "interview", score: stats.avgInterviewScore ?? 0, idx: 2 },
    { module: "simulation", score: stats.avgSimulationScore ?? 0, idx: 4 },
  ];

  const weakest = scores.sort((a, b) => a.score - b.score)[0];
  const tipIndex = Math.abs(weakest.idx) % COACH_TIPS.length;
  return COACH_TIPS[tipIndex];
}

// ── Work Readiness ──

// Minimum sessions and score to consider a module "completed"
const READINESS_SESSION_THRESHOLD = 3;
const READINESS_SCORE_THRESHOLD = 60;

function readinessState(
  sessionCount: number,
  avgScore: number | null,
): ReadinessState {
  if (sessionCount === 0) return "pending";
  if (
    sessionCount >= READINESS_SESSION_THRESHOLD &&
    avgScore !== null &&
    avgScore >= READINESS_SCORE_THRESHOLD
  )
    return "completed";
  return "in_progress";
}

function readinessPct(
  state: ReadinessState,
  sessionCount: number,
  avgScore: number | null,
): number | null {
  if (state === "pending") return null;
  if (state === "completed") return 100;
  // in_progress — blend session-progress with score-progress so the bar
  // moves both as the student does work and as their scores improve.
  const sessionProgress = Math.min(
    100,
    (sessionCount / READINESS_SESSION_THRESHOLD) * 100,
  );
  if (typeof avgScore === "number" && Number.isFinite(avgScore) && avgScore > 0) {
    return Math.max(5, Math.round((sessionProgress + avgScore) / 2));
  }
  // No score yet — show at least a sliver of progress for the work done.
  return Math.max(5, Math.round(sessionProgress));
}

function buildReadinessMeta(
  state: ReadinessState,
  sessionCount: number,
  avgScore: number | null,
  lockedHint: string,
): string {
  if (state === "pending") return lockedHint;
  const base = `${sessionCount} ${sessionCount === 1 ? "session" : "sessions"}`;
  if (typeof avgScore === "number" && Number.isFinite(avgScore) && avgScore > 0) {
    return `${base} · avg ${Math.round(avgScore)}%`;
  }
  return base;
}

export function buildWorkReadiness(
  stats: NewDashboardProps["stats"],
): WorkReadinessInfo {
  const sources: Array<{
    label: string;
    sessionCount: number;
    avgScore: number | null;
    accent: ReadinessAccent;
    lockedHint: string;
  }> = [
    {
      label: "Communication",
      sessionCount: stats.speechSessions,
      avgScore: stats.avgSpeechScore,
      accent: "teal",
      lockedHint: "Start Speech Coach to unlock",
    },
    {
      label: "Professional readiness",
      sessionCount: stats.cvAnalyses,
      avgScore: stats.avgCvScore,
      accent: "violet",
      lockedHint: "Run Resume Analysis to unlock",
    },
    {
      label: "Interview & Resume",
      sessionCount: stats.interviewSessions,
      avgScore: stats.avgInterviewScore,
      accent: "blue",
      lockedHint: "Take an AI interview to unlock",
    },
    {
      label: "Job performance",
      sessionCount: stats.simulationRuns,
      avgScore: stats.avgSimulationScore,
      accent: "amber",
      lockedHint: "Run a Work Simulation to unlock",
    },
  ];

  const items: WorkReadinessItem[] = sources.map((s) => {
    const state = readinessState(s.sessionCount, s.avgScore);
    return {
      label: s.label,
      state,
      sessionCount: s.sessionCount,
      avgScore: s.avgScore,
      pct: readinessPct(state, s.sessionCount, s.avgScore),
      accent: s.accent,
      meta: buildReadinessMeta(state, s.sessionCount, s.avgScore, s.lockedHint),
    };
  });

  const completedCount = items.filter((i) => i.state === "completed").length;
  const allPending = items.every((i) => i.state === "pending");
  const statusLabel = allPending
    ? "Not Started"
    : completedCount === items.length
      ? "Ready"
      : completedCount >= 2
        ? "On Track"
        : "In Progress";

  return { statusLabel, items };
}

// ── Module Cards for Practice & Learn grid ──

export function buildModuleCards(
  stats: NewDashboardProps["stats"],
): ModuleCardInfo[] {
  return [
    {
      module: "cv",
      href: "/cv/new",
      sessionCount: stats.cvAnalyses,
      avgScore: stats.avgCvScore,
    },
    {
      module: "speech",
      href: "/speech/coach",
      sessionCount: stats.speechSessions,
      avgScore: stats.avgSpeechScore,
    },
    {
      module: "simulation",
      href: "/simulations/new",
      sessionCount: stats.simulationRuns,
      avgScore: stats.avgSimulationScore,
    },
    {
      module: "interview",
      href: "/interview/new",
      sessionCount: stats.interviewSessions,
      avgScore: stats.avgInterviewScore,
    },
  ];
}

// ── Activity formatting ──

export function formatActivityTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatClusterRole(
  cluster?: string | null,
  role?: string | null,
): string {
  return `${cluster ?? "General Cluster"} - ${role ?? "General Role"}`;
}

// ── Interview Weekly Scores ──

function getWeekStart(date: Date): Date {
  const d = new Date(date);
  const day = d.getUTCDay(); // 0=Sun
  d.setUTCDate(d.getUTCDate() - day);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function weekLabel(weekStart: Date): string {
  return weekStart.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function buildInterviewWeeklyScores(
  scores: ScoreSnapshot[],
): WeekScore[] {
  const weekMap = new Map<
    string,
    { scores: number[]; confidences: number[]; start: Date }
  >();

  scores.forEach((snapshot) => {
    const createdAt =
      snapshot.createdAt instanceof Date
        ? snapshot.createdAt
        : snapshot.createdAt
          ? new Date(snapshot.createdAt)
          : new Date();
    const weekStart = getWeekStart(createdAt);
    const key = weekStart.toISOString();
    const overall = computeSnapshotAverage(snapshot);
    if (!weekMap.has(key)) {
      weekMap.set(key, { scores: [], confidences: [], start: weekStart });
    }
    const bucket = weekMap.get(key)!;
    if (overall !== null) {
      bucket.scores.push(overall);
      // Use confidenceScore as the "confidence" axis (0-100 → 0-10)
      const conf = snapshot.confidenceScore;
      if (typeof conf === "number" && Number.isFinite(conf)) {
        bucket.confidences.push(conf / 10);
      }
    }
  });

  // Build a fixed 8-week window ending this week
  const now = new Date();
  const thisWeekStart = getWeekStart(now);
  const weeks: WeekScore[] = [];
  for (let i = 7; i >= 0; i--) {
    const d = new Date(thisWeekStart);
    d.setUTCDate(d.getUTCDate() - i * 7);
    const key = d.toISOString();
    const bucket = weekMap.get(key);
    const avg = (arr: number[]) =>
      arr.length > 0
        ? parseFloat((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1))
        : null;
    weeks.push({
      week: weekLabel(d),
      score: bucket ? avg(bucket.scores) : null,
      confidence: bucket ? avg(bucket.confidences) : null,
    });
  }
  return weeks;
}

// ── Interview Skill Scores ──

export function buildInterviewSkillScores(
  averages: ScoreAverages,
): SkillScore[] {
  const toTen = (v: number | null) =>
    v !== null && Number.isFinite(v)
      ? parseFloat((v / 10).toFixed(1))
      : 0;

  const avgTwo = (a: number | null, b: number | null) => {
    const vals = [a, b].filter(
      (v): v is number => v !== null && Number.isFinite(v),
    );
    return vals.length > 0
      ? parseFloat((vals.reduce((s, n) => s + n, 0) / vals.length / 10).toFixed(1))
      : 0;
  };

  return [
    {
      skill: "Communication",
      score: toTen(averages.communicationClarityScore),
      color: "#6366f1",
    },
    {
      skill: "Problem Solving",
      score: avgTwo(averages.relevanceScore, averages.contentScore),
      color: "#10b981",
    },
    {
      skill: "Technical Skills",
      score: toTen(averages.technicalDepthScore),
      color: "#3b82f6",
    },
    {
      skill: "Teamwork",
      score: toTen(averages.behavioralStructureScore),
      color: "#f59e0b",
    },
    {
      skill: "Work Ethic",
      score: toTen(averages.confidenceScore),
      color: "#8b5cf6",
    },
  ];
}

// ── Interview Type Stats ──

const INTERVIEW_TYPE_COLORS: Record<string, string> = {
  Behavioral: "#6366f1",
  Technical: "#3b82f6",
  "Case Study": "#10b981",
  Situational: "#f59e0b",
};

function extractInterviewType(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return "Behavioral";
  }
  const m = metadata as Record<string, unknown>;
  const raw =
    typeof m.type === "string"
      ? m.type
      : typeof m.interviewType === "string"
        ? m.interviewType
        : typeof m.interview_type === "string"
          ? m.interview_type
          : null;
  if (!raw) return "Behavioral";
  const lower = raw.toLowerCase();
  if (lower.includes("technical")) return "Technical";
  if (lower.includes("case")) return "Case Study";
  if (lower.includes("situational")) return "Situational";
  return "Behavioral";
}

export function buildInterviewTypeStats(
  sessions: Array<{ metadata: unknown }>,
): InterviewTypeStat[] {
  if (sessions.length === 0) {
    return Object.keys(INTERVIEW_TYPE_COLORS).map((type) => ({
      type,
      pct: 0,
      avgScore: 0,
      color: INTERVIEW_TYPE_COLORS[type],
    }));
  }

  const counts: Record<string, number> = {};
  for (const session of sessions) {
    const type = extractInterviewType(session.metadata);
    counts[type] = (counts[type] ?? 0) + 1;
  }

  const total = sessions.length;
  return Object.keys(INTERVIEW_TYPE_COLORS).map((type) => ({
    type,
    pct: Math.round(((counts[type] ?? 0) / total) * 100),
    avgScore: 0, // avgScore per type not tracked in current schema
    color: INTERVIEW_TYPE_COLORS[type],
  }));
}

// ── Activity By Day ──

export function buildActivityByDay(activities: ActivityItem[]): ActivityDay[] {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 55); // 8 weeks (56 days, inclusive)

  const dayMap = new Map<string, number>();
  for (const a of activities) {
    const d = new Date(a.timestamp);
    if (d < cutoff) continue;
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    dayMap.set(key, (dayMap.get(key) ?? 0) + 1);
  }

  return Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));
}

// ── Weekly Goals ──

function startOfWeekUTC(date: Date): Date {
  const d = new Date(date);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday as start
  d.setUTCDate(d.getUTCDate() + diff);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

export function buildWeeklyGoals(activities: ActivityItem[]): WeeklyGoal[] {
  const weekStart = startOfWeekUTC(new Date()).getTime();

  const thisWeekTypes = new Set(
    activities
      .filter((a) => new Date(a.timestamp).getTime() >= weekStart)
      .map((a) => a.type),
  );

  return [
    { label: "Update Resume", completed: thisWeekTypes.has("cv") },
    { label: "Practice Interviews", completed: thisWeekTypes.has("interview") },
    { label: "Try a Work Simulation", completed: thisWeekTypes.has("simulation") },
    { label: "Practice Speech", completed: thisWeekTypes.has("speech") },
  ];
}
