import {
  CVAnalysisResponse,
  CVAnalysisSessionWithData,
  FieldValue,
  RecommendationItem,
} from "@/types/cv";

const SECTION_LABELS: Array<{ key: string; label: string }> = [
  { key: "contact", label: "Contact" },
  { key: "summary", label: "Summary" },
  { key: "experience", label: "Experience" },
  { key: "education", label: "Education" },
  { key: "skills", label: "Skills" },
  { key: "projects", label: "Projects" },
  { key: "certifications", label: "Certifications" },
  { key: "achievements", label: "Achievements" },
];

const ISSUE_COLORS = [
  "#6366f1",
  "#ef4444",
  "#22c55e",
  "#f97316",
  "#0ea5e9",
  "#a855f7",
];

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "the",
  "to",
  "of",
  "for",
  "in",
  "on",
  "with",
  "by",
  "at",
  "is",
  "are",
  "be",
  "this",
  "that",
  "from",
  "as",
  "or",
]);

export interface CVSessionPayload {
  id: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  fileName: string;
  overallScore: number;
  analysis: CVAnalysisResponse;
}

export interface CVSectionScore {
  section: string;
  score: number;
  improvement: number;
  trend: "up" | "down" | "stable";
}

export interface CVSectionTrendPoint {
  id: string;
  date: string;
  createdAt: string;
  [section: string]: string | number;
}

export interface CVMetricTrendPoint {
  id: string;
  date: string;
  createdAt: string;
  readabilityGrade: number | null;
  impactDensity: number | null;
  quantifiedBulletsRatio: number | null;
  actionVerbDiversity: number | null;
  processingMinutes: number | null;
}

export interface CVPhraseMode {
  phrase: string;
  count: number;
}

export interface CVOverviewInsights {
  totalAnalyses: number;
  averageScore: number;
  bestScore: number;
  latestScore: number;
  scoreDelta: number;
  totalIssues: number;
  totalRecommendations: number;
  dominantIssueLabel: string;
  scoreSeries: Array<{
    date: string;
    score: number;
    issues: number;
    recommendations: number;
  }>;
  sectionScores: CVSectionScore[];
  sectionScoreTrend: CVSectionTrendPoint[];
  sectionIssueTrend: CVSectionTrendPoint[];
  sectionStrengthTrend: CVSectionTrendPoint[];
  metricTrend: CVMetricTrendPoint[];
  topStrengthModes: CVPhraseMode[];
  topWeaknessModes: CVPhraseMode[];
  atsFlagsBySection: Array<{ section: string; count: number }>;
  recommendationPriorityDistribution: Array<{
    priority: string;
    count: number;
    percentage: number;
  }>;
  recommendationImpactEffortMatrix: Array<{
    impact: string;
    effort: string;
    count: number;
  }>;
  severityData: Array<{ priority: string; count: number; percentage: number }>;
  issueDistribution: Array<{
    type: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  heroHighlights: string[];
  riskHighlights: string[];
  priorityHighlights: string[];
  recommendationHighlights: string[];
  latestSessionId?: string;
  latestUpdatedAt?: string;
  strengthLabel: string;
  resumeChecklist: CVChecklistItem[];
  sectionsFound: CVSectionFoundItem[];
  coachFeedback: CVCoachFeedbackItem[];
  resumeTips: string[];
  nextSteps: CVNextStepItem[];
}

export type CVChecklistStatus = "strong" | "watch" | "action";

export interface CVChecklistItem {
  id: string;
  title: string;
  description: string;
  status: CVChecklistStatus;
  actionLabel?: string;
  actionTone?: "primary" | "secondary";
}

export interface CVSectionFoundItem {
  id: string;
  label: string;
  status: "complete" | "warning" | "missing";
}

export interface CVCoachFeedbackItem {
  tone: "positive" | "info";
  text: string;
}

export interface CVNextStepItem {
  id: string;
  label: string;
  completed: boolean;
}

interface PhraseStats {
  count: number;
  lastSeen: number;
}

interface AnalysisSummary {
  issueCount: number;
  recommendationCount: number;
  sectionScoreMap: Map<string, number>;
  sectionIssueCountMap: Map<string, number>;
  sectionStrengthCountMap: Map<string, number>;
  issueTypeCounts: Array<{ type: string; count: number }>;
  strengthPhrases: string[];
  weaknessPhrases: string[];
  readabilityGrade: number | null;
  impactDensity: number | null;
  quantifiedBulletsRatio: number | null;
  actionVerbDiversity: number | null;
  atsFlagsBySection: Map<string, number>;
  recommendationPriorities: string[];
  recommendationImpactEffortPairs: Array<{ impact: string; effort: string }>;
}

export function toCVSessionPayload(
  session: CVAnalysisSessionWithData
): CVSessionPayload | null {
  const analysisData = session.analysis?.analysis_data as
    | CVAnalysisResponse
    | undefined;

  if (!analysisData) {
    return null;
  }

  const overallScore =
    analysisData.analysis?.overall?.score ??
    session.analysis?.overall_score ??
    0;

  return {
    id: session.id,
    createdAt: session.created_at,
    updatedAt: session.updated_at,
    completedAt: session.completed_at,
    fileName: session.file_name,
    overallScore,
    analysis: analysisData,
  };
}

export function buildCVOverviewInsights(
  payloads: CVSessionPayload[]
): CVOverviewInsights {
  if (payloads.length === 0) {
    return {
      totalAnalyses: 0,
      averageScore: 0,
      bestScore: 0,
      latestScore: 0,
      scoreDelta: 0,
      totalIssues: 0,
      totalRecommendations: 0,
      dominantIssueLabel: "Balanced",
      scoreSeries: [],
      sectionScores: [],
      sectionScoreTrend: [],
      sectionIssueTrend: [],
      sectionStrengthTrend: [],
      metricTrend: [],
      topStrengthModes: [],
      topWeaknessModes: [],
      atsFlagsBySection: [],
      recommendationPriorityDistribution: [],
      recommendationImpactEffortMatrix: [],
      severityData: [],
      issueDistribution: [],
      heroHighlights: [],
      riskHighlights: [],
      priorityHighlights: [],
      recommendationHighlights: [],
      latestSessionId: undefined,
      latestUpdatedAt: undefined,
      strengthLabel: "Starting out",
      resumeChecklist: [],
      sectionsFound: [],
      coachFeedback: [],
      resumeTips: [],
      nextSteps: [],
    };
  }

  const sorted = [...payloads].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const sectionStats = new Map<
    string,
    { total: number; count: number; first?: number; last?: number }
  >();
  const issueTypeCounts = new Map<string, number>();
  const strengthModeMap = new Map<string, PhraseStats>();
  const weaknessModeMap = new Map<string, PhraseStats>();
  const atsFlagCountsBySection = new Map<string, number>();
  const recommendationPriorityCounts = new Map<string, number>();
  const recommendationImpactEffortCounts = new Map<string, number>();

  let totalIssues = 0;
  let totalRecommendations = 0;

  const scoreSeries: CVOverviewInsights["scoreSeries"] = [];
  const sectionScoreTrend: CVSectionTrendPoint[] = [];
  const sectionIssueTrend: CVSectionTrendPoint[] = [];
  const sectionStrengthTrend: CVSectionTrendPoint[] = [];
  const metricTrend: CVMetricTrendPoint[] = [];

  sorted.forEach((payload, index) => {
    const summary = summariseAnalysis(payload.analysis);
    const dateLabel = formatShortDate(payload.createdAt);

    totalIssues += summary.issueCount;
    totalRecommendations += summary.recommendationCount;

    const sectionScorePoint: CVSectionTrendPoint = {
      id: payload.id,
      date: dateLabel,
      createdAt: payload.createdAt,
    };
    const sectionIssuePoint: CVSectionTrendPoint = {
      id: payload.id,
      date: dateLabel,
      createdAt: payload.createdAt,
    };
    const sectionStrengthPoint: CVSectionTrendPoint = {
      id: payload.id,
      date: dateLabel,
      createdAt: payload.createdAt,
    };

    SECTION_LABELS.forEach(({ label }) => {
      const score = summary.sectionScoreMap.get(label) ?? 0;
      const issueCount = summary.sectionIssueCountMap.get(label) ?? 0;
      const strengthCount = summary.sectionStrengthCountMap.get(label) ?? 0;

      sectionScorePoint[label] = Math.round(clamp(score));
      sectionIssuePoint[label] = issueCount;
      sectionStrengthPoint[label] = strengthCount;

      const stats = sectionStats.get(label) ?? { total: 0, count: 0 };
      if (stats.count === 0) {
        stats.first = score;
      }
      stats.total += score;
      stats.count += 1;
      stats.last = score;
      sectionStats.set(label, stats);
    });

    summary.issueTypeCounts.forEach(({ type, count }) => {
      issueTypeCounts.set(type, (issueTypeCounts.get(type) ?? 0) + count);
    });

    summary.strengthPhrases.forEach((phrase) => {
      registerPhrase(strengthModeMap, phrase, index);
    });
    summary.weaknessPhrases.forEach((phrase) => {
      registerPhrase(weaknessModeMap, phrase, index);
    });

    summary.atsFlagsBySection.forEach((count, sectionLabel) => {
      atsFlagCountsBySection.set(
        sectionLabel,
        (atsFlagCountsBySection.get(sectionLabel) ?? 0) + count
      );
    });

    summary.recommendationPriorities.forEach((priority) => {
      recommendationPriorityCounts.set(
        priority,
        (recommendationPriorityCounts.get(priority) ?? 0) + 1
      );
    });

    summary.recommendationImpactEffortPairs.forEach(({ impact, effort }) => {
      const pairKey = `${impact}::${effort}`;
      recommendationImpactEffortCounts.set(
        pairKey,
        (recommendationImpactEffortCounts.get(pairKey) ?? 0) + 1
      );
    });

    scoreSeries.push({
      date: dateLabel,
      score: Math.round(clamp(payload.overallScore)),
      issues: summary.issueCount,
      recommendations: summary.recommendationCount,
    });
    sectionScoreTrend.push(sectionScorePoint);
    sectionIssueTrend.push(sectionIssuePoint);
    sectionStrengthTrend.push(sectionStrengthPoint);
    metricTrend.push({
      id: payload.id,
      date: dateLabel,
      createdAt: payload.createdAt,
      readabilityGrade: summary.readabilityGrade,
      impactDensity: summary.impactDensity,
      quantifiedBulletsRatio: summary.quantifiedBulletsRatio,
      actionVerbDiversity: summary.actionVerbDiversity,
      processingMinutes: calculateProcessingMinutes(payload),
    });
  });

  const sectionScores: CVSectionScore[] = Array.from(sectionStats.entries())
    .map(([section, stats]) => {
      const average = stats.count ? stats.total / stats.count : 0;
      const improvement =
        typeof stats.last === "number" && typeof stats.first === "number"
          ? stats.last - stats.first
          : 0;
      let trend: "up" | "down" | "stable" = "stable";
      if (improvement >= 3) trend = "up";
      else if (improvement <= -3) trend = "down";

      return {
        section,
        score: Math.round(clamp(average)),
        improvement: Math.round(improvement),
        trend,
      };
    })
    .sort((a, b) => b.score - a.score);

  const issueDistribution = Array.from(issueTypeCounts.entries())
    .map(([type, count], index) => ({
      type,
      count,
      percentage: 0,
      color: ISSUE_COLORS[index % ISSUE_COLORS.length],
    }))
    .slice(0, 8);

  const totalIssueTypes = issueDistribution.reduce(
    (sum, item) => sum + item.count,
    0
  );
  issueDistribution.forEach((item) => {
    item.percentage = totalIssueTypes
      ? Math.round((item.count / totalIssueTypes) * 100)
      : 0;
  });

  const severityTotal = totalIssues + totalRecommendations;
  const severityData = [
    {
      priority: "Issues",
      count: totalIssues,
      percentage: severityTotal
        ? Math.round((totalIssues / severityTotal) * 100)
        : 0,
    },
    {
      priority: "Recommendations",
      count: totalRecommendations,
      percentage: severityTotal
        ? Math.round((totalRecommendations / severityTotal) * 100)
        : 0,
    },
  ].filter((item) => item.count > 0);

  const averageScore =
    payloads.reduce((sum, item) => sum + item.overallScore, 0) /
    payloads.length;
  const bestScore = Math.max(...payloads.map((item) => item.overallScore), 0);
  const latestScore = sorted[sorted.length - 1]?.overallScore ?? 0;
  const firstScore = sorted[0]?.overallScore ?? 0;
  const scoreDelta = latestScore - firstScore;

  const latestAnalysis = sorted[sorted.length - 1]?.analysis;
  const latestPayload = sorted[sorted.length - 1];

  const heroHighlights = latestAnalysis
    ? extractStrengthHighlights(latestAnalysis).slice(0, 3)
    : [];
  const riskHighlights = latestAnalysis
    ? extractIssueHighlights(latestAnalysis).slice(0, 3)
    : [];
  const priorityHighlights =
    latestAnalysis?.analysis?.skills?.coverage?.skills_used_not_listed?.slice(0, 3) ??
    [];
  const recommendationHighlights = latestAnalysis
    ? extractRecommendationHighlights(latestAnalysis).slice(0, 3)
    : [];

  const dominantIssueLabel =
    issueDistribution.length > 0 ? issueDistribution[0].type : "Balanced";

  const strengthLabel = resolveStrengthLabel(latestScore);
  const resumeChecklist = buildResumeChecklist(latestAnalysis);
  const sectionsFound = buildSectionsFound(latestAnalysis);
  const coachFeedback = buildCoachFeedback({
    heroHighlights,
    riskHighlights,
    recommendationHighlights,
  });
  const resumeTips = buildResumeTips(latestAnalysis, recommendationHighlights);
  const nextSteps = buildNextSteps(resumeChecklist, recommendationHighlights);

  const recommendationPriorityDistribution = toCountDistribution(
    recommendationPriorityCounts
  );
  const recommendationImpactEffortMatrix = Array.from(
    recommendationImpactEffortCounts.entries()
  )
    .map(([pairKey, count]) => {
      const [impact, effort] = pairKey.split("::");
      return { impact, effort, count };
    })
    .sort((a, b) => b.count - a.count);

  return {
    totalAnalyses: payloads.length,
    averageScore: Math.round(averageScore || 0),
    bestScore: Math.round(bestScore || 0),
    latestScore: Math.round(latestScore || 0),
    scoreDelta: Math.round(scoreDelta || 0),
    totalIssues,
    totalRecommendations,
    dominantIssueLabel,
    scoreSeries,
    sectionScores,
    sectionScoreTrend,
    sectionIssueTrend,
    sectionStrengthTrend,
    metricTrend,
    topStrengthModes: toPhraseModes(strengthModeMap),
    topWeaknessModes: toPhraseModes(weaknessModeMap),
    atsFlagsBySection: Array.from(atsFlagCountsBySection.entries())
      .map(([section, count]) => ({ section, count }))
      .sort((a, b) => b.count - a.count),
    recommendationPriorityDistribution,
    recommendationImpactEffortMatrix,
    severityData,
    issueDistribution,
    heroHighlights,
    riskHighlights,
    priorityHighlights,
    recommendationHighlights,
    latestSessionId: latestPayload?.id,
    latestUpdatedAt: latestPayload?.updatedAt ?? latestPayload?.createdAt,
    strengthLabel,
    resumeChecklist,
    sectionsFound,
    coachFeedback,
    resumeTips,
    nextSteps,
  };
}

function summariseAnalysis(analysis: CVAnalysisResponse): AnalysisSummary {
  const fieldValues = collectFieldValues(analysis.analysis);
  const issueCount = fieldValues.reduce(
    (sum, field) => sum + (field.issues?.length ?? 0),
    0
  );
  const recommendationCountFromFields = fieldValues.reduce((sum, field) => {
    if (
      (field.issues?.length ?? 0) > 0 &&
      field.recommended &&
      field.recommended !== field.original
    ) {
      return sum + 1;
    }
    return sum;
  }, 0);

  const issueMap = new Map<string, number>();
  const strengthPhrases: string[] = [];
  const weaknessPhrases: string[] = [];
  fieldValues.forEach((field) => {
    field.issues?.forEach((issue) => {
      const key = issue.trim();
      if (!key) return;
      issueMap.set(key, (issueMap.get(key) ?? 0) + 1);
      weaknessPhrases.push(key);
    });
    field.strengths?.forEach((strength) => {
      if (!strength.trim()) return;
      strengthPhrases.push(strength);
    });
  });

  const sectionScoreMap = new Map<string, number>();
  const sectionIssueCountMap = new Map<string, number>();
  const sectionStrengthCountMap = new Map<string, number>();
  const atsFlagsBySection = new Map<string, number>();

  SECTION_LABELS.forEach(({ key, label }) => {
    const sectionNode = sectionValue(analysis, key);
    const sectionFields = collectFieldValues(sectionNode);
    sectionScoreMap.set(label, scoreForSection(analysis, key));
    sectionIssueCountMap.set(
      label,
      sectionFields.reduce((sum, field) => sum + (field.issues?.length ?? 0), 0)
    );
    sectionStrengthCountMap.set(
      label,
      sectionFields.reduce(
        (sum, field) => sum + (field.strengths?.length ?? 0),
        0
      )
    );
    atsFlagsBySection.set(label, collectAtsFlags(sectionNode).length);
  });

  const recommendations = collectRecommendations(analysis.analysis);
  const recommendationPriorities = recommendations.map(
    (item) => item.priority ?? "unspecified"
  );
  const recommendationImpactEffortPairs = recommendations.map((item) => ({
    impact: item.impact ?? "unknown",
    effort: item.effort ?? "unknown",
  }));

  return {
    issueCount,
    recommendationCount: Math.max(
      recommendationCountFromFields,
      recommendations.length
    ),
    sectionScoreMap,
    sectionIssueCountMap,
    sectionStrengthCountMap,
    issueTypeCounts: Array.from(issueMap.entries()).map(([type, count]) => ({
      type,
      count,
    })),
    strengthPhrases,
    weaknessPhrases,
    readabilityGrade: asNumber(analysis.analysis?.overall?.readability_grade),
    impactDensity:
      asNumber(analysis.analysis?.overall?.impact_density) ??
      asNumber(analysis.analysis?.summary?.impact_density),
    quantifiedBulletsRatio:
      toPercent(asNumber(analysis.analysis?.overall?.quantified_bullets_ratio)) ??
      toPercent(
        asNumber(analysis.analysis?.experience?.metrics?.quantified_bullets_ratio)
      ),
    actionVerbDiversity:
      toPercent(asNumber(analysis.analysis?.overall?.action_verb_diversity)) ??
      toPercent(
        asNumber(analysis.analysis?.experience?.metrics?.action_verb_diversity)
      ),
    atsFlagsBySection,
    recommendationPriorities,
    recommendationImpactEffortPairs,
  };
}

function scoreForSection(analysis: CVAnalysisResponse, sectionKey: string): number {
  const section = sectionValue(analysis, sectionKey);
  if (!section) return 70;

  const sectionRecord = asRecord(section);
  if (!sectionRecord) return 70;

  if (sectionKey === "contact") {
    const score = asNumber(sectionRecord.completeness_score);
    return score != null ? clamp(score * 100) : 70;
  }
  if (sectionKey === "summary") {
    const score = asNumber(sectionRecord.clarity_score);
    return score != null ? clamp(score * 100) : 70;
  }
  if (sectionKey === "experience") {
    const metrics = asRecord(sectionRecord.metrics);
    const ratio = asNumber(metrics?.quantified_bullets_ratio);
    if (ratio != null) {
      return clamp(ratio * 100);
    }
    return 70;
  }
  if (sectionKey === "skills") {
    const distribution = asRecord(sectionRecord.distribution);
    const balance = asString(distribution?.category_balance);
    if (balance === "high") return 90;
    if (balance === "medium") return 75;
    if (balance === "low") return 60;
    return 70;
  }
  if (sectionKey === "projects") {
    const metrics = asRecord(sectionRecord.metrics);
    const ratio = asNumber(metrics?.outcome_ratio);
    if (ratio != null) {
      return clamp(ratio * 100);
    }
    return 70;
  }
  if (sectionKey === "education") {
    const signals = asRecord(sectionRecord.signals);
    const strength = asString(signals?.academic_strength);
    if (strength === "high") return 90;
    if (strength === "medium") return 75;
    if (strength === "low") return 60;
    return 70;
  }
  if (sectionKey === "certifications") {
    const signals = asRecord(sectionRecord.signals);
    const credibility = asString(signals?.credibility_level);
    if (credibility === "high") return 90;
    if (credibility === "medium") return 75;
    if (credibility === "low") return 60;
    return 70;
  }
  if (sectionKey === "achievements") {
    const metrics = asRecord(sectionRecord.metrics);
    const ratio = asNumber(metrics?.quantified_ratio);
    if (ratio != null) {
      return clamp(ratio * 100);
    }
    return 70;
  }

  return 70;
}

function collectFieldValues(data: unknown): FieldValue[] {
  const results: FieldValue[] = [];

  const walk = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach((item) => walk(item));
      return;
    }
    if (typeof node !== "object") {
      return;
    }

    const record = node as Record<string, unknown>;
    if (
      "original" in record &&
      "recommended" in record &&
      "issues" in record &&
      "strengths" in record
    ) {
      results.push(record as FieldValue);
      return;
    }

    Object.values(record).forEach((value) => walk(value));
  };

  walk(data);
  return results;
}

function collectRecommendations(data: unknown): RecommendationItem[] {
  const results: RecommendationItem[] = [];

  const walk = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach((item) => walk(item));
      return;
    }
    if (typeof node !== "object") {
      return;
    }

    const record = node as Record<string, unknown>;
    const recommendations = record.recommendations;
    if (Array.isArray(recommendations)) {
      recommendations.forEach((item) => {
        if (!item || typeof item !== "object") return;
        results.push(item as RecommendationItem);
      });
    }

    Object.entries(record).forEach(([key, value]) => {
      if (key === "recommendations") return;
      walk(value);
    });
  };

  walk(data);
  return results;
}

function collectAtsFlags(data: unknown): string[] {
  const flags: string[] = [];

  const walk = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach((item) => walk(item));
      return;
    }
    if (typeof node !== "object") {
      return;
    }

    const record = node as Record<string, unknown>;
    if (Array.isArray(record.ats_flags)) {
      record.ats_flags.forEach((flag) => {
        if (typeof flag === "string" && flag.trim()) {
          flags.push(flag.trim());
        }
      });
    }
    Object.values(record).forEach((value) => walk(value));
  };

  walk(data);
  return Array.from(new Set(flags));
}

function extractIssueHighlights(analysis: CVAnalysisResponse): string[] {
  const fieldValues = collectFieldValues(analysis.analysis);
  const issues = fieldValues.flatMap((field) => field.issues || []);
  return Array.from(new Set(issues)).slice(0, 5);
}

function extractStrengthHighlights(analysis: CVAnalysisResponse): string[] {
  const fieldValues = collectFieldValues(analysis.analysis);
  const strengths = fieldValues.flatMap((field) => field.strengths || []);
  return Array.from(new Set(strengths)).slice(0, 5);
}

function extractRecommendationHighlights(analysis: CVAnalysisResponse): string[] {
  const fieldValues = collectFieldValues(analysis.analysis);
  const recommendations = fieldValues
    .filter(
      (field) =>
        (field.issues?.length ?? 0) > 0 &&
        field.recommended &&
        field.recommended !== field.original
    )
    .map((field) =>
      field.original && field.recommended
        ? `Replace "${field.original}" with "${field.recommended}"`
        : "Update recommended field"
    );
  return recommendations.slice(0, 5);
}

function formatShortDate(timestamp: string): string {
  const formatter = new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  });

  return formatter.format(new Date(timestamp));
}

function resolveStrengthLabel(score: number): string {
  if (score >= 80) return "Job Ready";
  if (score >= 65) return "Promising";
  if (score >= 50) return "Building";
  return "Needs Focus";
}

function resolveStatusFromScore(
  score?: number | null,
  thresholds: { strong: number; watch: number } = { strong: 0.75, watch: 0.6 }
): CVChecklistStatus {
  if (typeof score !== "number" || Number.isNaN(score)) {
    return "watch";
  }
  if (score >= thresholds.strong) return "strong";
  if (score >= thresholds.watch) return "watch";
  return "action";
}

function buildResumeChecklist(
  analysis?: CVAnalysisResponse | null
): CVChecklistItem[] {
  if (!analysis?.analysis) return [];

  const { contact, summary, experience } = analysis.analysis;
  const formattingScore = contact?.formatting_score ?? null;
  const formattingStatus = resolveStatusFromScore(formattingScore, {
    strong: 0.75,
    watch: 0.6,
  });

  const verbDiversity = experience?.metrics?.action_verb_diversity ?? null;
  const jobStatus = resolveStatusFromScore(verbDiversity, {
    strong: 0.7,
    watch: 0.55,
  });

  const alignmentScore =
    summary?.role_target_alignment ??
    experience?.alignment?.target_role_alignment ??
    null;
  const alignmentStatus = resolveStatusFromScore(alignmentScore, {
    strong: 0.7,
    watch: 0.55,
  });

  const focusStatement = summary?.focus_statement_present ?? null;
  const objectiveStatus: CVChecklistStatus = focusStatement ? "strong" : "action";

  const clarityScore = summary?.clarity_score ?? null;
  const commStatus = resolveStatusFromScore(clarityScore, {
    strong: 0.7,
    watch: 0.55,
  });

  return [
    {
      id: "formatting",
      title: "Formatting layout",
      description:
        formattingStatus === "strong"
          ? "Looks good, high accessibility score"
          : formattingStatus === "watch"
            ? "Tidy spacing and improve formatting consistency"
            : "Inconsistent spacing and section structure",
      status: formattingStatus,
    },
    {
      id: "job-description",
      title: "Job description",
      description:
        jobStatus === "strong"
          ? "Action verbs and metrics are landing well"
          : "Need strong action verbs for impact",
      status: jobStatus,
      actionLabel: jobStatus === "action" ? "Fix With AI" : undefined,
      actionTone: jobStatus === "action" ? "secondary" : undefined,
    },
    {
      id: "interview-alignment",
      title: "Interview Alignment",
      description:
        alignmentStatus === "strong"
          ? "Align your experience with STAR responses"
          : "Surface STAR-ready stories with clearer outcomes",
      status: alignmentStatus,
    },
    {
      id: "career-objective",
      title: "Career Objective",
      description: focusStatement
        ? "Focus statement is present and clear"
        : "Need to add at least 1-2 sentences about your career",
      status: objectiveStatus,
      actionLabel: !focusStatement ? "Write with AI" : undefined,
      actionTone: !focusStatement ? "primary" : undefined,
    },
    {
      id: "communication",
      title: "Workplace Communication",
      description:
        commStatus === "strong"
          ? "Tone is clear. Professional and inclusive"
          : "Clarify tone and communication outcomes",
      status: commStatus,
    },
  ];
}

function buildSectionsFound(
  analysis?: CVAnalysisResponse | null
): CVSectionFoundItem[] {
  if (!analysis?.analysis) return [];
  const bundle = analysis.analysis;
  const analyzedSections = Array.isArray(bundle.metadata?.analyzed_sections)
    ? (bundle.metadata?.analyzed_sections as string[])
    : [];

  const hasSection = (key: string) =>
    analyzedSections.includes(key) ||
    Boolean(bundle[key as keyof typeof bundle]);

  const careerObjectiveMissing = bundle.summary?.focus_statement_present === false;
  const referencesMissing = !bundle.references?.items?.length;

  return [
    {
      id: "contact",
      label: "Contacts",
      status: hasSection("contact") ? "complete" : "warning",
    },
    {
      id: "experience",
      label: "Work Experience",
      status: hasSection("experience") ? "complete" : "warning",
    },
    {
      id: "skills",
      label: "Skills",
      status: hasSection("skills") ? "complete" : "warning",
    },
    {
      id: "objective",
      label: "Career Objective",
      status: careerObjectiveMissing ? "warning" : "complete",
    },
    {
      id: "references",
      label: "References",
      status: referencesMissing ? "missing" : "complete",
    },
  ];
}

function buildCoachFeedback({
  heroHighlights,
  riskHighlights,
  recommendationHighlights,
}: {
  heroHighlights: string[];
  riskHighlights: string[];
  recommendationHighlights: string[];
}): CVCoachFeedbackItem[] {
  const feedback: CVCoachFeedbackItem[] = [];

  if (heroHighlights[0]) {
    feedback.push({ tone: "positive", text: heroHighlights[0] });
  }

  const suggestions = riskHighlights.length
    ? riskHighlights
    : recommendationHighlights;

  suggestions.slice(0, 2).forEach((text) => {
    feedback.push({ tone: "info", text });
  });

  if (feedback.length < 3) {
    const defaults = [
      "You’re doing a great job getting started. Your structure is reader-friendly.",
      "Keep bullet points under 2 lines for better readability.",
      "Match resume bullet points to common interview answers.",
    ];
    defaults.slice(0, 3 - feedback.length).forEach((text, index) => {
      feedback.push({ tone: index === 0 ? "positive" : "info", text });
    });
  }

  return feedback.slice(0, 3);
}

function buildResumeTips(
  analysis?: CVAnalysisResponse | null,
  recommendationHighlights: string[] = []
): string[] {
  const tips: string[] = [];
  if (analysis?.analysis) {
    const { experience, summary, skills, projects } = analysis.analysis;
    const quantifiedRatio = experience?.metrics?.quantified_bullets_ratio;
    if (typeof quantifiedRatio === "number" && quantifiedRatio < 0.6) {
      tips.push("Quantify more bullet points with measurable results.");
    }
    const summaryLength = summary?.length_words;
    if (typeof summaryLength === "number" && summaryLength < 35) {
      tips.push("Expand your summary to 2-3 lines for clarity.");
    }
    const missingSkills = skills?.coverage?.skills_used_not_listed ?? [];
    if (missingSkills.length) {
      tips.push(`Add missing skills like ${missingSkills.slice(0, 2).join(", ")}.`);
    }
    const missingLinks = projects?.coverage?.missing_links ?? [];
    if (missingLinks.length) {
      tips.push("Add links to key projects or case studies.");
    }
  }

  recommendationHighlights.forEach((rec) => {
    if (tips.length < 3) tips.push(rec);
  });

  const defaults = [
    "Use action verbs (helped -> led).",
    "Keep bullets under 2 lines.",
    "Match resume to interview prompts.",
  ];

  defaults.forEach((tip) => {
    if (tips.length < 3) tips.push(tip);
  });

  return tips.slice(0, 3);
}

function buildNextSteps(
  checklist: CVChecklistItem[],
  recommendationHighlights: string[]
): CVNextStepItem[] {
  const candidates = checklist.map((item) => ({
    id: item.id,
    label: item.title,
    completed: item.status === "strong",
  }));

  const steps: CVNextStepItem[] = candidates.slice(0, 3);

  recommendationHighlights.forEach((rec, index) => {
    if (steps.length >= 3) return;
    steps.push({
      id: `rec-${index}`,
      label: rec,
      completed: false,
    });
  });

  return steps.slice(0, 3);
}

function sectionValue(analysis: CVAnalysisResponse, sectionKey: string): unknown {
  if (!analysis.analysis) return null;
  return analysis.analysis[sectionKey as keyof typeof analysis.analysis];
}

function calculateProcessingMinutes(payload: CVSessionPayload): number | null {
  const startedAt = new Date(payload.createdAt).getTime();
  const endedSource = payload.completedAt ?? payload.updatedAt ?? payload.createdAt;
  const endedAt = new Date(endedSource).getTime();
  if (!Number.isFinite(startedAt) || !Number.isFinite(endedAt)) return null;
  const duration = Math.max(0, endedAt - startedAt);
  return Math.round((duration / 60000) * 10) / 10;
}

function registerPhrase(map: Map<string, PhraseStats>, value: string, index: number) {
  const normalized = normalizePhrase(value);
  if (!normalized) return;
  const existing = map.get(normalized);
  if (existing) {
    existing.count += 1;
    existing.lastSeen = index;
  } else {
    map.set(normalized, { count: 1, lastSeen: index });
  }
}

function normalizePhrase(value: string): string | null {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;

  const tokens = cleaned.split(" ").filter((token) => token && !STOP_WORDS.has(token));
  if (tokens.length === 0) return null;
  return tokens.join(" ");
}

function toPhraseModes(map: Map<string, PhraseStats>): CVPhraseMode[] {
  return Array.from(map.entries())
    .sort((a, b) => {
      if (b[1].count !== a[1].count) return b[1].count - a[1].count;
      if (b[1].lastSeen !== a[1].lastSeen) return b[1].lastSeen - a[1].lastSeen;
      return a[0].localeCompare(b[0]);
    })
    .slice(0, 10)
    .map(([phrase, stats]) => ({
      phrase: titleCase(phrase),
      count: stats.count,
    }));
}

function toCountDistribution(map: Map<string, number>) {
  const total = Array.from(map.values()).reduce((sum, count) => sum + count, 0);
  return Array.from(map.entries())
    .map(([priority, count]) => ({
      priority: titleCase(priority),
      count,
      percentage: total ? Math.round((count / total) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

function toPercent(value: number | null): number | null {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  if (value <= 1) return Math.round(clamp(value * 100));
  return Math.round(clamp(value));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function clamp(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function titleCase(value: string): string {
  return value
    .split(/[_\s]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
