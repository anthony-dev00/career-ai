"use client";

import * as React from "react";
import { BarChart2, Target } from "lucide-react";
import { Pill } from "@instructure/ui";
import { cn } from "@/lib/utils";
import type {
  AssessmentSchema,
  AssessmentResponses,
  AssessmentQuestion,
} from "./assessmentTemplates";
import type * as RechartsTypes from "recharts";

// ─── Lazy-load recharts as a single module ────────────────────────────────────

type RechartsModule = typeof RechartsTypes;

function useRecharts() {
  const [recharts, setRecharts] = React.useState<RechartsModule | null>(null);
  React.useEffect(() => {
    import("recharts").then(setRecharts);
  }, []);
  return recharts;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Short label for chart axes — truncate long strings */
function shortLabel(label: string, max = 18): string {
  return label.length > max ? label.slice(0, max - 1) + "…" : label;
}

/** Likert score → colour on a green–amber–red spectrum */
function likertColor(score: number): string {
  if (score >= 4) return "hsl(142 71% 45%)";
  if (score >= 3) return "hsl(38 92% 50%)";
  return "hsl(0 72% 51%)";
}

// ─── Radar Section ────────────────────────────────────────────────────────────

interface RadarDataPoint {
  label: string;
  value: number;
  fullMark: number;
}

function RadarSection({
  data,
  rc,
}: {
  data: RadarDataPoint[];
  rc: RechartsModule;
}) {
  const {
    RadarChart,
    Radar,
    PolarGrid,
    PolarAngleAxis,
    PolarRadiusAxis,
    ResponsiveContainer,
    Tooltip,
  } = rc;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Target className="h-4 w-4 text-primary" />
        <h4 className="text-sm font-semibold text-foreground">Skill radar</h4>
      </div>
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="75%" data={data}>
            <PolarGrid stroke="hsl(var(--border))" />
            <PolarAngleAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
            />
            <PolarRadiusAxis
              angle={30}
              domain={[0, 5]}
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              tickCount={4}
            />
            <Radar
              name="Score"
              dataKey="value"
              stroke="hsl(var(--primary))"
              fill="hsl(var(--primary))"
              fillOpacity={0.18}
              strokeWidth={2}
            />
            <Tooltip
              formatter={(value: number) => [value.toFixed(1), "Score"]}
              contentStyle={{
                fontSize: 12,
                borderRadius: 8,
                border: "1px solid hsl(var(--border))",
              }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ─── Bar Section ──────────────────────────────────────────────────────────────

interface BarDataPoint {
  label: string;
  value: number;
  max: number;
}

function BarSection({
  data,
  rc,
}: {
  data: BarDataPoint[];
  rc: RechartsModule;
}) {
  const { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Cell } = rc;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <BarChart2 className="h-4 w-4 text-primary" />
        <h4 className="text-sm font-semibold text-foreground">Rating breakdown</h4>
      </div>
      <div className="h-[200px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 0, right: 24, bottom: 0, left: 8 }}
          >
            <XAxis
              type="number"
              domain={[0, 5]}
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              tickCount={6}
            />
            {/*
              Original width={120} consumed too much of a 375px screen (leaving
              only ~230px for bars). Reduced to 90px which still fits most
              truncated labels while giving bars adequate room on mobile.
            */}
            <YAxis
              type="category"
              dataKey="label"
              width={90}
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
            />
            <Tooltip
              formatter={(value: number) => [value.toFixed(1), "Score"]}
              contentStyle={{
                fontSize: 12,
                borderRadius: 8,
                border: "1px solid hsl(var(--border))",
              }}
            />
            <Bar dataKey="value" radius={[0, 4, 4, 0]}>
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={likertColor(entry.value)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ─── Summary Pill ─────────────────────────────────────────────────────────────

function ScorePill({ score, max = 5 }: { score: number; max?: number }) {
  const pct = Math.round((score / max) * 100);
  const color: "success" | "warning" | "danger" =
    pct >= 80 ? "success" : pct >= 60 ? "warning" : "danger";
  return <Pill color={color}>{`${score.toFixed(1)} / ${max}`}</Pill>;
}

// ─── Non-numeric Summary ──────────────────────────────────────────────────────

function TextSummary({
  question,
  response,
}: {
  question: AssessmentQuestion;
  response: AssessmentResponses[string];
}) {
  if (response == null || response === "") return null;

  if (question.type === "ranking" && Array.isArray(response)) {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {question.label}
        </p>
        <ol className="space-y-1">
          {(response as string[]).map((item, i) => (
            <li key={item} className="flex items-center gap-2 text-sm">
              <Pill color="primary">{String(i + 1)}</Pill>
              {item}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (question.type === "multiple_choice") {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {question.label}
        </p>
        <p className="text-sm font-medium text-foreground">{String(response)}</p>
      </div>
    );
  }

  if (question.type === "short_answer") {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {question.label}
        </p>
        <p className="text-sm italic text-foreground">&ldquo;{String(response)}&rdquo;</p>
      </div>
    );
  }

  return null;
}

// ─── Main Component ───────────────────────────────────────────────────────────

interface AssessmentResultsProps {
  schema: AssessmentSchema;
  responses: AssessmentResponses;
  className?: string;
}

export function AssessmentResults({
  schema,
  responses,
  className,
}: AssessmentResultsProps) {
  const rc = useRecharts();

  const likertQuestions = schema.questions.filter((q) => q.type === "likert");
  const nonNumericQuestions = schema.questions.filter(
    (q) => q.type !== "likert",
  );

  const likertData: RadarDataPoint[] = likertQuestions
    .filter((q) => responses[q.id] != null)
    .map((q) => ({
      label: shortLabel(q.label),
      value: responses[q.id] as number,
      fullMark: 5,
    }));

  const avgScore =
    likertData.length > 0
      ? likertData.reduce((sum, d) => sum + d.value, 0) / likertData.length
      : null;

  const useRadar = likertData.length >= 3;
  const useBar = likertData.length > 0 && !useRadar;

  const barData: BarDataPoint[] = likertData.map((d) => ({
    // Shorter truncation (16 chars) to fit the reduced YAxis width on mobile
    label: shortLabel(d.label, 16),
    value: d.value,
    max: 5,
  }));

  if (Object.keys(responses).length === 0) {
    return (
      <div
        className={cn(
          "rounded-xl border border-border bg-muted/30 p-6 text-center",
          className,
        )}
      >
        <p className="text-sm text-muted-foreground">
          No responses to display yet.
        </p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-6", className)}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-foreground">
            Your results — {schema.title}
          </h3>
          {avgScore != null && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Average score across rated items
            </p>
          )}
        </div>
        {avgScore != null && <ScorePill score={avgScore} />}
      </div>

      {/* Radar chart — 3+ likert questions */}
      {useRadar && (
        <div className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5">
          {rc ? (
            <RadarSection data={likertData} rc={rc} />
          ) : (
            <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
              Loading chart…
            </div>
          )}
        </div>
      )}

      {/* Bar chart — 1–2 likert questions */}
      {useBar && (
        <div className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5">
          {rc ? (
            <BarSection data={barData} rc={rc} />
          ) : (
            <div className="flex h-[200px] items-center justify-center text-sm text-muted-foreground">
              Loading chart…
            </div>
          )}
        </div>
      )}

      {/* Non-numeric responses */}
      {nonNumericQuestions.length > 0 && (
        <div className="space-y-3">
          {nonNumericQuestions.map((q) => {
            const response = responses[q.id];
            if (response == null || response === "") return null;
            return (
              <TextSummary key={q.id} question={q} response={response} />
            );
          })}
        </div>
      )}
    </div>
  );
}
