/**
 * CareerClusterMatch.tsx
 *
 * Drop path: apps/web/src/components/curriculum/widgets/CareerClusterMatch.tsx
 *
 * Maps the student's Interest Inventory assessment responses to career clusters
 * using a predefined weighting matrix, then displays match percentages as a
 * ranked list with bar chart visualization.
 *
 * Usage (standalone, from saved responses):
 *   <CareerClusterMatch responses={savedResponses} />
 *
 * Usage (connected to workspace context — same pattern as SelfAssessmentWidget):
 *   const { assessmentResponses } = useLessonWorkspace();
 *   <CareerClusterMatch responses={assessmentResponses["interest-inventory"]} />
 *
 * The mapping is deterministic (no API call needed) — it runs client-side from
 * the prebuilt CAREER_CLUSTER_MATRIX.
 */

"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  Info,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AssessmentResponses } from "./SelfAssessment";

// ─── Recharts dynamic imports ─────────────────────────────────────────────────
// All cast to any — recharts defaultProps typing conflicts with next/dynamic
/* eslint-disable @typescript-eslint/no-explicit-any */
const BarChart = dynamic<any>(() => import("recharts").then((m) => m.BarChart as any), { ssr: false });
const Bar = dynamic<any>(() => import("recharts").then((m) => m.Bar as any), { ssr: false });
const XAxis = dynamic<any>(() => import("recharts").then((m) => m.XAxis as any), { ssr: false });
const YAxis = dynamic<any>(() => import("recharts").then((m) => m.YAxis as any), { ssr: false });
const Tooltip = dynamic<any>(() => import("recharts").then((m) => m.Tooltip as any), { ssr: false });
const Cell = dynamic<any>(() => import("recharts").then((m) => m.Cell as any), { ssr: false });
const ResponsiveContainer = dynamic<any>(() => import("recharts").then((m) => m.ResponsiveContainer as any), { ssr: false });
/* eslint-enable @typescript-eslint/no-explicit-any */

// ─── Career Cluster Definitions ───────────────────────────────────────────────

export interface CareerCluster {
  id: string;
  label: string;
  description: string;
  color: string;
  /** Example careers within the cluster */
  examples: string[];
}

export const CAREER_CLUSTERS: CareerCluster[] = [
  {
    id: "technology",
    label: "Technology & Engineering",
    description: "Design, build, and maintain systems and software that shape the world.",
    color: "#6366f1",
    examples: ["Software Developer", "Network Engineer", "Cybersecurity Analyst", "Robotics Engineer"],
  },
  {
    id: "healthcare",
    label: "Healthcare & Medicine",
    description: "Support, diagnose, and improve human health and wellbeing.",
    color: "#10b981",
    examples: ["Registered Nurse", "Physician", "Physical Therapist", "Medical Researcher"],
  },
  {
    id: "business",
    label: "Business & Finance",
    description: "Plan, manage, and grow organizations, money, and markets.",
    color: "#f59e0b",
    examples: ["Financial Analyst", "Marketing Manager", "Entrepreneur", "Accountant"],
  },
  {
    id: "arts",
    label: "Arts & Communication",
    description: "Create, communicate, and inspire through media, design, and storytelling.",
    color: "#ec4899",
    examples: ["Graphic Designer", "Journalist", "Film Director", "UX Designer"],
  },
  {
    id: "education",
    label: "Education & Human Services",
    description: "Guide, support, and empower people to reach their full potential.",
    color: "#8b5cf6",
    examples: ["Teacher", "School Counselor", "Social Worker", "Child Psychologist"],
  },
  {
    id: "science",
    label: "Science & Research",
    description: "Investigate, discover, and advance human understanding of the world.",
    color: "#06b6d4",
    examples: ["Biologist", "Data Scientist", "Environmental Scientist", "Chemist"],
  },
  {
    id: "trades",
    label: "Trades & Manufacturing",
    description: "Build, repair, and create using technical skills and craftsmanship.",
    color: "#f97316",
    examples: ["Electrician", "Welder", "HVAC Technician", "Civil Engineer"],
  },
];

// ─── Career Cluster Matrix ────────────────────────────────────────────────────
//
// Maps interest inventory question responses to cluster weights.
// Structure: { questionId: { answer: { clusterId: weight } } }
// Weights are additive across questions. Final scores are normalized to 0-100%.

type ClusterWeights = Partial<Record<string, number>>;

const CAREER_CLUSTER_MATRIX: Record<string, Record<string, ClusterWeights>> = {
  // career_cluster (multiple choice): direct cluster signal
  career_cluster: {
    "Technology & Engineering": { technology: 10, science: 3 },
    "Healthcare & Medicine": { healthcare: 10, science: 4, education: 2 },
    "Business & Finance": { business: 10, arts: 2 },
    "Arts & Communication": { arts: 10, education: 2, business: 2 },
    "Education & Human Services": { education: 10, healthcare: 3, arts: 2 },
    "Science & Research": { science: 10, technology: 4, healthcare: 2 },
    "Trades & Manufacturing": { trades: 10, technology: 4 },
  },
  // working_style (multiple choice): moderate signal
  working_style: {
    "Independently, with clear goals": {
      science: 3, technology: 3, arts: 2, business: 2,
    },
    "In a small team (2–4 people)": {
      technology: 2, business: 3, arts: 3, healthcare: 2,
    },
    "In a large team or organization": {
      business: 4, education: 3, healthcare: 2,
    },
    "Varies — I adapt to the situation": {
      education: 3, business: 3, healthcare: 3, arts: 2,
    },
  },
  // enjoy_working_with (ranking): first-place pick gives strongest signal
  enjoy_working_with: {
    People: { education: 5, healthcare: 5, business: 3, arts: 2 },
    "Data & Numbers": { science: 5, business: 5, technology: 4 },
    "Ideas & Concepts": { science: 4, arts: 4, technology: 3, business: 2 },
    "Physical Objects": { trades: 6, healthcare: 3, technology: 2 },
    Technology: { technology: 6, science: 4, business: 2 },
  },
  // work_environment (from Work Values / Readiness Check if present)
  work_environment: {
    "Office / corporate setting": { business: 4, technology: 3 },
    "Outdoors / in the field": { trades: 4, science: 4 },
    "Remote / working from home": { technology: 5, arts: 4, business: 2 },
    "Hospital, school, or community setting": { healthcare: 5, education: 5 },
    "Creative studio or workshop": { arts: 6, trades: 3 },
  },
};

// ─── Mapping Logic ────────────────────────────────────────────────────────────

export interface ClusterMatchResult {
  cluster: CareerCluster;
  score: number;  // 0-100
  rank: number;
}

export function computeClusterMatches(
  responses: AssessmentResponses
): ClusterMatchResult[] {
  const rawScores: Record<string, number> = {};

  for (const [questionId, answer] of Object.entries(responses)) {
    const questionMap = CAREER_CLUSTER_MATRIX[questionId];
    if (!questionMap) continue;

    // Determine the effective answer string
    let answerKey: string | null = null;

    if (typeof answer === "string") {
      answerKey = answer;
    } else if (Array.isArray(answer)) {
      // Ranking: first item in the ranked list is strongest signal
      answerKey = answer[0] ?? null;
    }

    if (!answerKey) continue;

    const weights = questionMap[answerKey];
    if (!weights) continue;

    for (const [clusterId, weight] of Object.entries(weights)) {
      if (weight == null) continue;
      rawScores[clusterId] = (rawScores[clusterId] ?? 0) + weight;
    }
  }

  // Normalize to 0-100
  const maxScore = Math.max(...Object.values(rawScores), 1);

  return CAREER_CLUSTERS.map((cluster, _i) => ({
    cluster,
    score: Math.round(((rawScores[cluster.id] ?? 0) / maxScore) * 100),
    rank: 0, // filled below
  }))
    .sort((a, b) => b.score - a.score)
    .map((item, i) => ({ ...item, rank: i + 1 }));    
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface CareerClusterMatchProps {
  /** Assessment responses from the Interest Inventory (and optionally other assessments) */
  responses: AssessmentResponses;
  /** Show all clusters or just top N. Default: 4 */
  showTop?: number;
  /** If true, hides the expand button and shows all */
  expanded?: boolean;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function CareerClusterMatch({
  responses,
  showTop = 4,
  expanded: expandedProp = false,
}: CareerClusterMatchProps) {
  const [showAll, setShowAll] = useState(expandedProp);
  const [selectedCluster, setSelectedCluster] = useState<CareerCluster | null>(null);

  const matches = useMemo(() => computeClusterMatches(responses), [responses]);

  const hasResponses = Object.keys(responses).length > 0;

  if (!hasResponses) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/30 px-6 py-8 text-center">
        <Briefcase className="mx-auto mb-3 h-7 w-7 text-muted-foreground/50" />
        <p className="text-sm font-medium text-muted-foreground">
          Complete the Interest Inventory
        </p>
        <p className="mt-1 text-xs text-muted-foreground/70">
          Your career cluster matches will appear here after you submit your
          interest responses.
        </p>
      </div>
    );
  }

  const topMatch = matches[0];
  const visibleMatches = showAll ? matches : matches.slice(0, showTop);

  // Chart data — top 5 for the bar chart
  const chartData = matches.slice(0, 5).map((m) => ({
    name: m.cluster.label.split(" ")[0], // first word only for label
    fullName: m.cluster.label,
    score: m.score,
    fill: m.cluster.color,
  }));

  return (
    <div className="space-y-5">
      <div
        className="relative overflow-hidden rounded-xl border p-4"
        style={{
          borderColor: `${topMatch.cluster.color}40`,
          background: `${topMatch.cluster.color}08`,
        }}
      >
        <div className="flex items-start gap-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
            style={{ background: topMatch.cluster.color }}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted-foreground">
              Top Career Match
            </p>
            <p className="mt-0.5 text-base font-bold text-foreground">
              {topMatch.cluster.label}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {topMatch.cluster.description}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {topMatch.cluster.examples.slice(0, 3).map((ex) => (
                <span
                  key={ex}
                  className="rounded-full px-2 py-0.5 text-xs font-medium text-white"
                  style={{ background: topMatch.cluster.color }}
                >
                  {ex}
                </span>
              ))}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <span
              className="text-2xl font-black tabular-nums"
              style={{ color: topMatch.cluster.color }}
            >
              {topMatch.score}%
            </span>
            <p className="text-xs text-muted-foreground">match</p>
          </div>
        </div>
      </div>

      {/* Bar Chart */}
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="mb-3 text-sm font-semibold">All Career Clusters</h3>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 0, right: 0, bottom: 0, left: -28 }}
            >
              <YAxis
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${v}%`}
              />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                formatter={(value: unknown, _name: unknown, props: { payload?: { fullName?: string } }) => [
                  `${value as unknown as number}% match`,
                  props.payload?.fullName,
                ]}
                labelFormatter={() => ""}
              />
              <Bar dataKey="score" radius={[4, 4, 0, 0]}>
                {chartData.map((entry, index) => (
                  <Cell key={index} fill={entry.fill} fillOpacity={0.85} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Ranked list */}
      <div className="space-y-2">
        {visibleMatches.map((match) => (
          <ClusterMatchRow
            key={match.cluster.id}
            match={match}
            isSelected={selectedCluster?.id === match.cluster.id}
            onSelect={() =>
              setSelectedCluster((prev) =>
                prev?.id === match.cluster.id ? null : match.cluster
              )
            }
          />
        ))}
      </div>

      {/* Expanded details panel */}
      {selectedCluster && (
        <div className="rounded-xl border border-border bg-muted/30 p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-sm font-semibold">{selectedCluster.label}</h4>
            <button
              onClick={() => setSelectedCluster(null)}
              className="text-muted-foreground hover:text-foreground text-xs"
            >
              Close
            </button>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed mb-3">
            {selectedCluster.description}
          </p>
          <p className="text-xs font-medium mb-1.5">Example careers:</p>
          <div className="flex flex-wrap gap-1.5">
            {selectedCluster.examples.map((ex) => (
              <span
                key={ex}
                className="rounded-full border px-2.5 py-0.5 text-xs"
                style={{
                  borderColor: `${selectedCluster.color}40`,
                  color: selectedCluster.color,
                }}
              >
                {ex}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Show more / less toggle */}
      {!expandedProp && matches.length > showTop && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-muted/30 py-2 text-xs font-medium text-muted-foreground hover:bg-muted/50 transition-colors"
        >
          {showAll ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Show fewer
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Show all {matches.length} clusters
            </>
          )}
        </button>
      )}

      {/* Methodology note */}
      <div className="flex items-start gap-2 rounded-lg bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>
          Match percentages are based on your Interest Inventory responses.
          Completing more assessments improves accuracy.
        </p>
      </div>
    </div>
  );
}

// ─── Row ──────────────────────────────────────────────────────────────────────

function ClusterMatchRow({
  match,
  isSelected,
  onSelect,
}: {
  match: ClusterMatchResult;
  isSelected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      onClick={onSelect}
      className={cn(
        "w-full rounded-lg border p-3 text-left transition-all hover:bg-muted/50",
        isSelected ? "border-primary/30 bg-primary/5" : "border-border bg-card"
      )}
    >
      <div className="flex items-center gap-3">
        {/* Rank badge */}
        <span className="w-5 shrink-0 text-center text-xs font-bold text-muted-foreground">
          #{match.rank}
        </span>

        {/* Color dot */}
        <div
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ background: match.cluster.color }}
        />

        {/* Label */}
        <span className="flex-1 truncate text-xs font-medium">
          {match.cluster.label}
        </span>

        {/* Progress bar + score */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-20 overflow-hidden rounded-full bg-muted h-1.5">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${match.score}%`,
                background: match.cluster.color,
              }}
            />
          </div>
          <span className="w-8 text-right text-xs font-semibold tabular-nums">
            {match.score}%
          </span>
        </div>
      </div>
    </button>
  );
}
