"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  ClipboardList,
  Clock,
  Download,
  FileText,
  Lightbulb,
  MessageSquare,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Alert } from "@instructure/ui";

import { CurriculumCompletionTrigger } from "@/components/curriculum/shared/CurriculumCompletionTrigger";
import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";
import { SCORE_LABELS } from "@/lib/interview-metrics";
import { cn } from "@/lib/utils";

export type ScoreDetail = {
  key: string;
  label: string;
  score: number | null;
  comment: string | null;
};

export type ScoreItemData = {
  id: string;
  index: number;
  question: string;
  answer: string;
  createdAtStr: string;
  snapshotAverage: number | null;
  details: ScoreDetail[];
  category: string;
  categoryTone: "opening" | "behavioural" | "technical" | "closing";
  whatWorked: string | null;
  whatWorkedLabel: string | null;
  sharpen: string | null;
  sharpenLabel: string | null;
};

export type TranscriptEntry = {
  id: string;
  role: string;
  text: string;
};

export type TimelinePoint = {
  index: number;
  label: string;
  overall: number | null;
  createdAt: string;
};

export type RadarPoint = {
  metric: string;
  score: number | null;
};

export type RecentSessionItem = {
  id: string;
  label: string;
  questionCount: number;
  average: number | null;
  delta: number | null;
  durationLabel: string | null;
  whenLabel: string;
  isCurrent: boolean;
};

export type ScoreClientProps = {
  interviewId: string;
  interviewStatus: string;
  statusPillColorValue: "success" | "warning" | "danger";
  createdAtStr: string;
  duration: string;
  hasScores: boolean;
  waitingForCompletion: boolean;
  prematureExit: boolean;
  latestAverage: number | null;
  overallAverage: number | null;
  previousAverage: number | null;
  userOverallAverage: number | null;
  totalUserSessions: number;
  scoreCount: number;
  transcriptCount: number;
  billedTokens: number | null;
  billedDurationLabel: string | null;
  timeline: TimelinePoint[];
  radarData: RadarPoint[];
  transcripts: TranscriptEntry[];
  scoreItems: ScoreItemData[];
  averages: Record<string, number | null>;
  userAverages: Record<string, number | null>;
  recentSessions: RecentSessionItem[];
  sessionCluster: string | null;
  sessionRole: string | null;
  curriculumClassId: string | null;
  curriculumLessonId: string | null;
  returnTo: string | null;
};


function verdictFromScore(score: number | null): {
  label: string;
  tone: "good" | "mid" | "low" | "pending";
} {
  if (score === null) return { label: "Pending", tone: "pending" };
  if (score >= 75) return { label: "Interview-ready", tone: "good" };
  if (score >= 60) return { label: "Solid foundation", tone: "mid" };
  return { label: "Keep practising", tone: "low" };
}

function summaryHead(score: number | null, delta: number | null): string {
  if (score === null) return "Your scorecard is on the way.";
  if (delta !== null && delta >= 5) return "Your strongest run so far. The story-arcs landed.";
  if (delta !== null && delta <= -5) return "A step back — let's pick the thread up next time.";
  if (score >= 80) return "Sharp, decisive answers across the board.";
  if (score >= 70) return "Solid run — you're trending up.";
  if (score >= 55) return "Workable answers — sharpen the structure.";
  return "A practice run. Let's tighten the fundamentals.";
}

function summaryBody(
  averages: Record<string, number | null>,
  scoreItems: ScoreItemData[],
): string {
  const valid = (Object.entries(averages) as Array<[string, number | null]>).filter(
    ([, v]) => typeof v === "number",
  ) as Array<[string, number]>;
  if (valid.length === 0) {
    return "Once scores arrive we'll surface your strongest and weakest answers here.";
  }
  const sortedDesc = [...valid].sort((a, b) => b[1] - a[1]);
  const sortedAsc = [...valid].sort((a, b) => a[1] - b[1]);
  const top = sortedDesc[0];
  const bottom = sortedAsc[0];
  const topLabel = SCORE_LABELS[top[0] as keyof typeof SCORE_LABELS] ?? top[0];
  const bottomLabel = SCORE_LABELS[bottom[0] as keyof typeof SCORE_LABELS] ?? bottom[0];

  const weakestQ = [...scoreItems]
    .filter((s) => typeof s.snapshotAverage === "number")
    .sort((a, b) => (a.snapshotAverage as number) - (b.snapshotAverage as number))[0];
  const weakestText = weakestQ
    ? ` The ${truncateQuestion(weakestQ.question)} question is the next area to sharpen.`
    : "";

  return `Your ${topLabel.toLowerCase()} carried this run — it scored ${top[1]} on average. ${bottomLabel} is where the next gains live (${bottom[1]} avg).${weakestText}`;
}

function truncateQuestion(q: string): string {
  const trimmed = q.replace(/[?.!]+$/, "");
  if (trimmed.length <= 32) return `"${trimmed}"`;
  return `"${trimmed.slice(0, 32).trim()}…"`;
}

function deltaPill(delta: number | null):
  | { label: string; tone: "up" | "down" | "flat" }
  | null {
  if (delta === null) return null;
  const rounded = Math.round(delta);
  if (rounded > 0) return { label: `▲ +${rounded}`, tone: "up" };
  if (rounded < 0) return { label: `▼ ${rounded}`, tone: "down" };
  return { label: "— flat", tone: "flat" };
}

function pickColorClass(tone: "opening" | "behavioural" | "technical" | "closing"): string {
  switch (tone) {
    case "opening":
      return "bg-[#ECE7FB] text-[#4A2FB0]";
    case "behavioural":
      return "bg-[#ECE7FB] text-[#4A2FB0]";
    case "technical":
      return "bg-[#E6F1FB] text-[#0E68B3]";
    case "closing":
      return "bg-[#D8F0DD] text-[#03893D]";
  }
}


function ScoreGauge({ score }: { score: number | null }) {
  const value = typeof score === "number" ? Math.max(0, Math.min(100, score)) : 0;
  const r = 42;
  const circumference = 2 * Math.PI * r;
  const dash = (value / 100) * circumference;

  return (
    <div className="relative w-44 h-44 flex-shrink-0">
      <svg width="176" height="176" viewBox="0 0 100 100" className="-rotate-90">
        <defs>
          <linearGradient id="gradGauge" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#5DA8FF" />
            <stop offset="60%" stopColor="#9C7DF2" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth={9}
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="url(#gradGauge)"
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          style={{ filter: "drop-shadow(0 0 12px rgba(107,76,216,0.55))" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="flex items-baseline">
          <span className="text-[48px] font-bold text-white leading-none tabular-nums tracking-tight">
            {score === null ? "—" : Math.round(value)}
          </span>
          <span className="text-base text-white/60 ml-0.5">/100</span>
        </div>
      </div>
    </div>
  );
}


function TrendChart({
  timeline,
  userAverage,
}: {
  timeline: TimelinePoint[];
  userAverage: number | null;
}) {
  const valid = timeline.filter(
    (p): p is TimelinePoint & { overall: number } => typeof p.overall === "number",
  );
  if (valid.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-[#6B7780]">
        Score trend will appear once your answers are scored.
      </div>
    );
  }

  const width = 500;
  const height = 200;
  const padX = 40;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const xFor = (i: number) =>
    valid.length === 1 ? width / 2 : padX + (i / (valid.length - 1)) * innerW;
  const yFor = (v: number) => padY + (1 - v / 100) * innerH;

  const points = valid.map((p, i) => ({ x: xFor(i), y: yFor(p.overall), value: p.overall, label: p.label }));
  const polyLine = points.map((p) => `${p.x},${p.y}`).join(" ");
  const polyArea = `${points[0].x},${height - padY} ${polyLine} ${points[points.length - 1].x},${height - padY}`;
  const avgY = typeof userAverage === "number" ? yFor(userAverage) : null;

  return (
    <div className="relative">
      <div className="flex items-start gap-2">
        <div className="flex flex-col justify-between h-48 py-2 text-[11px] font-mono text-[#6B7780]">
          <span>100</span>
          <span>75</span>
          <span>50</span>
          <span>25</span>
          <span>0</span>
        </div>
        <div className="relative flex-1">
          <div className="relative h-48 border-l border-b border-[#E1E5E8]">
            <div
              aria-hidden
              className="absolute inset-0"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(0deg, transparent 0 24.5%, #E1E5E8 24.5% 25%)",
              }}
            />
            <svg
              viewBox={`0 0 ${width} ${height}`}
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full overflow-visible"
            >
              <defs>
                <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0E68B3" stopOpacity="0.30" />
                  <stop offset="100%" stopColor="#6B4CD8" stopOpacity="0" />
                </linearGradient>
              </defs>
              {avgY !== null && (
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={avgY}
                  y2={avgY}
                  stroke="#9EA6AD"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                />
              )}
              <polygon fill="url(#areaGrad)" points={polyArea} />
              <polyline
                fill="none"
                stroke="#0E68B3"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polyLine}
              />
              {points.map((p) => (
                <circle
                  key={`pt-${p.label}`}
                  cx={p.x}
                  cy={p.y}
                  r={6}
                  fill={p.value >= 70 ? "#0E68B3" : p.value >= 55 ? "#F59E0B" : "#E0061F"}
                  stroke="#fff"
                  strokeWidth={3}
                />
              ))}
            </svg>
          </div>
          <div className="absolute -bottom-5 left-0 right-0 flex justify-between text-[11px] text-[#6B7780] tabular-nums">
            {points.map((p) => (
              <span key={`lbl-${p.label}`}>{p.label}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}


function CategoryBars({
  averages,
  userAverages,
}: {
  averages: Record<string, number | null>;
  userAverages: Record<string, number | null>;
}) {
  return (
    <div className="grid gap-x-6 gap-y-3 md:grid-cols-2">
      {(Object.entries(SCORE_LABELS) as Array<[string, string]>).map(([field, label], idx) => {
        const value = averages[field];
        const avg = userAverages[field];
        const v = typeof value === "number" ? Math.max(0, Math.min(100, value)) : null;
        const a = typeof avg === "number" ? Math.max(0, Math.min(100, avg)) : null;
        const tone = v === null ? "neutral" : v >= 75 ? "good" : v >= 60 ? "neutral" : "warn";
        const palette =
          tone === "good"
            ? idx % 2 === 0
              ? "from-[#1A9A55] to-[#03893D]"
              : "from-[#0E68B3] to-[#6B4CD8]"
            : tone === "warn"
            ? "from-[#FBBF24] to-[#F59E0B]"
            : "from-[#0E68B3] to-[#6B4CD8]";

        return (
          <div key={field} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 items-center">
            <span className="text-[13px] font-bold text-[#2D3B45]">{label}</span>
            <span className="text-[13px] font-bold text-[#2D3B45] tabular-nums">
              {v === null ? "—" : Math.round(v)}
              {a !== null && (
                <span className="ml-1 text-[10px] font-normal text-[#6B7780]">
                  vs {Math.round(a)}
                </span>
              )}
            </span>
            <div className="col-span-2 relative h-2 bg-[#E1E5E8] rounded-full overflow-visible">
              {v !== null && (
                <div
                  className={cn(
                    "absolute left-0 top-0 bottom-0 rounded-full bg-gradient-to-r",
                    palette,
                  )}
                  style={{ width: `${v}%` }}
                />
              )}
              {a !== null && (
                <div
                  className="absolute -top-[3px] -bottom-[3px] w-[2px] bg-[#6B7780] opacity-60 rounded-[1px]"
                  style={{ left: `${a}%` }}
                  aria-label={`Your average ${Math.round(a)}`}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}


function QuestionRow({
  item,
  userAverages,
  defaultOpen,
}: {
  item: ScoreItemData;
  userAverages: Record<string, number | null>;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const score = item.snapshotAverage;
  const sv = typeof score === "number" ? Math.round(score) : null;
  const userAvgList = (Object.values(userAverages) as Array<number | null>).filter(
    (n): n is number => typeof n === "number",
  );
  const userMean =
    userAvgList.length > 0
      ? userAvgList.reduce((a, b) => a + b, 0) / userAvgList.length
      : null;
  const delta =
    sv !== null && userMean !== null ? Math.round(sv - userMean) : null;
  const barTone = sv === null ? "neutral" : sv >= 75 ? "good" : sv >= 55 ? "neutral" : "warn";
  const barClass =
    barTone === "good"
      ? "from-[#0E68B3] to-[#6B4CD8]"
      : barTone === "warn"
      ? "from-[#FBBF24] to-[#F59E0B]"
      : "from-[#F87171] to-[#E0061F]";

  const hasFeedback = item.whatWorked || item.sharpen;

  return (
    <div
      className={cn(
        "border-b border-[#E1E5E8] last:border-b-0 transition-colors",
        open ? "bg-gradient-to-b from-[#FAFBFD] to-white" : "hover:bg-[#F2F4F4]",
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full grid grid-cols-[2.25rem_1fr_5rem_7rem] gap-3.5 px-4 py-3.5 items-center text-left"
        aria-expanded={open}
      >
        <div
          className={cn(
            "w-9 h-9 rounded-canvas-md inline-flex items-center justify-center font-mono font-bold text-sm",
            open
              ? "bg-gradient-to-br from-[#0E68B3] to-[#6B4CD8] text-white"
              : "bg-[#F2F4F4] text-[#2D3B45]",
          )}
        >
          Q{item.index}
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-[#2D3B45] leading-snug">
            {item.question || "(no question text)"}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-[#6B7780]">
            <span
              className={cn(
                "inline-flex items-center px-1.5 py-0.5 rounded-full font-bold tracking-wide",
                pickColorClass(item.categoryTone),
              )}
            >
              {item.category}
            </span>
            {item.whatWorkedLabel && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full font-bold bg-[#D8F0DD] text-[#03893D]">
                {item.whatWorkedLabel}
              </span>
            )}
            {item.sharpenLabel && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full font-bold bg-[#FEF3C7] text-[#92400E]">
                {item.sharpenLabel}
              </span>
            )}
          </div>
        </div>
        <div className="hidden md:block">
          <div className="h-2 rounded-full bg-[#E1E5E8] overflow-hidden">
            <div
              className={cn("h-full bg-gradient-to-r", barClass)}
              style={{ width: sv === null ? "0%" : `${sv}%` }}
            />
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono text-lg font-bold tabular-nums leading-none text-[#2D3B45]">
            {sv === null ? "—" : sv}
            <span className="text-xs font-normal text-[#6B7780]">/100</span>
          </div>
          <div className="mt-1 text-[11px] text-[#6B7780] flex items-center justify-end gap-1">
            {delta !== null ? (
              delta > 0 ? (
                <span className="text-[#03893D] font-bold">▲ +{delta}</span>
              ) : delta < 0 ? (
                <span className="text-[#C04400] font-bold">▼ {delta}</span>
              ) : (
                <span>vs avg</span>
              )
            ) : null}
            <ChevronDown
              className={cn("w-3.5 h-3.5 transition-transform", open && "rotate-180")}
              aria-hidden
            />
          </div>
        </div>
      </button>
      {open && (
        <div className="px-4 pb-4">
          {item.answer && (
            <div className="relative rounded-canvas-md border border-[#E1E5E8] bg-[#FAFBFD] px-4 py-3.5 text-[13px] leading-[1.55] text-[#2D3B45]">
              <span className="absolute -top-2 left-3 px-1.5 text-[10px] font-bold uppercase tracking-wider text-[#6B7780] bg-white">
                Your answer
              </span>
              <p className="whitespace-pre-wrap">&ldquo;{item.answer}&rdquo;</p>
            </div>
          )}
          {hasFeedback && (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {item.whatWorked && (
                <div className="rounded-canvas-md border border-[rgba(3,137,61,0.2)] bg-[rgba(3,137,61,0.05)] px-3.5 py-3 text-[13px] leading-[1.5] text-[#2D3B45]">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#03893D]">
                    ✓ What worked
                  </div>
                  {item.whatWorked}
                </div>
              )}
              {item.sharpen && (
                <div className="rounded-canvas-md border border-[rgba(245,158,11,0.25)] bg-[rgba(245,158,11,0.05)] px-3.5 py-3 text-[13px] leading-[1.5] text-[#2D3B45]">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#92400E]">
                    → Sharpen
                  </div>
                  {item.sharpen}
                </div>
              )}
            </div>
          )}
          <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-4">
            {item.details.map((entry) => (
              <div
                key={entry.key}
                className="rounded-canvas-sm border border-[#E1E5E8] bg-white px-3 py-2"
              >
                <div className="flex justify-between items-baseline">
                  <p className="text-[11px] font-bold text-[#2D3B45]">{entry.label}</p>
                  <span className="text-[11px] font-bold text-[#6B7780] tabular-nums">
                    {entry.score === null ? "—" : `${Math.round(entry.score)}/100`}
                  </span>
                </div>
                {entry.comment && (
                  <p className="mt-1 text-[11px] leading-snug text-[#6B7780]">{entry.comment}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


function CoachNextSteps({
  scoreItems,
  averages,
}: {
  scoreItems: ScoreItemData[];
  averages: Record<string, number | null>;
}) {
  const valid = (Object.entries(averages) as Array<[string, number | null]>).filter(
    ([, v]) => typeof v === "number",
  ) as Array<[string, number]>;
  const sortedDesc = [...valid].sort((a, b) => b[1] - a[1]);
  const sortedAsc = [...valid].sort((a, b) => a[1] - b[1]);
  const strength = sortedDesc[0];
  const growth = sortedAsc[0];
  const weakestQ = [...scoreItems]
    .filter((s) => typeof s.snapshotAverage === "number")
    .sort((a, b) => (a.snapshotAverage as number) - (b.snapshotAverage as number))[0];

  const items: Array<{
    tone: "good" | "grow" | "next";
    glyph: string;
    title: string;
    sub: string;
  }> = [];

  if (strength) {
    const lbl = SCORE_LABELS[strength[0] as keyof typeof SCORE_LABELS] ?? strength[0];
    items.push({
      tone: "good",
      glyph: "✓",
      title: `Keep leaning on ${lbl.toLowerCase()}`,
      sub: `Your ${lbl.toLowerCase()} averaged ${strength[1]}. Carry that detail and tone into every behavioural prompt.`,
    });
  }
  if (growth && (!strength || growth[0] !== strength[0])) {
    const lbl = SCORE_LABELS[growth[0] as keyof typeof SCORE_LABELS] ?? growth[0];
    items.push({
      tone: "grow",
      glyph: "!",
      title: `Sharpen your ${lbl.toLowerCase()}`,
      sub: `Lowest dimension (${growth[1]}). Aim to close every behavioural answer with an explicit Result — outcome, number, change.`,
    });
  }
  if (weakestQ) {
    items.push({
      tone: "next",
      glyph: "→",
      title: "Drill the weakest question",
      sub: `${truncateQuestion(weakestQ.question)} scored ${Math.round(
        weakestQ.snapshotAverage ?? 0,
      )}. Replay a focused 3-prompt practice on this prompt type.`,
    });
  }

  if (items.length === 0) {
    return (
      <p className="text-[13px] text-[#6B7780] px-1 py-2">
        Coaching guidance will appear once your answers are scored.
      </p>
    );
  }

  return (
    <div>
      {items.map((item, idx) => (
        <div
          key={idx}
          className="grid grid-cols-[1.625rem_1fr] gap-2.5 py-2.5 border-t border-[#E1E5E8] first:border-t-0"
        >
          <span
            className={cn(
              "w-[1.625rem] h-[1.625rem] rounded-canvas-md inline-flex items-center justify-center font-bold text-xs",
              item.tone === "good" && "bg-[#D8F0DD] text-[#03893D]",
              item.tone === "grow" && "bg-[#FEF3C7] text-[#92400E]",
              item.tone === "next" && "bg-[#ECE7FB] text-[#4A2FB0]",
            )}
          >
            {item.glyph}
          </span>
          <div>
            <h4 className="text-sm font-bold text-[#2D3B45] leading-snug">{item.title}</h4>
            <p className="mt-0.5 text-[12px] text-[#6B7780] leading-[1.4]">{item.sub}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function RecentSessionsCard({
  sessions,
  totalCount,
}: {
  sessions: RecentSessionItem[];
  totalCount: number;
}) {
  if (sessions.length === 0) return null;
  return (
    <div>
      {sessions.map((s) => {
        const pill = deltaPill(s.delta);
        return (
          <Link
            key={s.id}
            href={`/interview/${s.id}/score`}
            className={cn(
              "grid grid-cols-[2.5rem_1fr_auto] gap-3 px-3 py-2.5 rounded-canvas-md items-center",
              s.isCurrent ? "bg-[#E6F1FB]" : "hover:bg-[#F2F4F4]",
            )}
          >
            <div
              className={cn(
                "w-10 h-10 rounded-canvas-md inline-flex items-center justify-center font-mono font-bold tabular-nums",
                s.isCurrent ? "bg-[#0E68B3] text-white" : "bg-[#F2F4F4] text-[#2D3B45]",
              )}
            >
              {s.average === null ? "—" : Math.round(s.average)}
            </div>
            <div className="min-w-0">
              <p
                className={cn(
                  "text-[13px] font-bold truncate",
                  s.isCurrent ? "text-[#0E68B3]" : "text-[#2D3B45]",
                )}
              >
                {s.label} · {s.questionCount}Q
              </p>
              <p className="text-[11px] text-[#6B7780] truncate">
                {s.whenLabel}
                {s.durationLabel ? ` · ${s.durationLabel}` : ""}
                {s.isCurrent ? " · This session" : ""}
              </p>
            </div>
            {pill && (
              <span
                className={cn(
                  "inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-bold",
                  pill.tone === "up" && "bg-[#D8F0DD] text-[#03893D]",
                  pill.tone === "down" && "bg-[#FCE5D9] text-[#C04400]",
                  pill.tone === "flat" && "bg-[#F2F4F4] text-[#6B7780]",
                )}
              >
                {pill.label}
              </span>
            )}
          </Link>
        );
      })}
      {totalCount > sessions.length && (
        <div className="px-3 pt-2 text-right">
          <Link
            href="/interview/history"
            className="text-xs text-[#0E68B3] font-bold hover:underline"
          >
            View all {totalCount}
          </Link>
        </div>
      )}
    </div>
  );
}

function BestMomentCard({
  scoreItems,
  transcripts,
}: {
  scoreItems: ScoreItemData[];
  transcripts: TranscriptEntry[];
}) {
  const best = [...scoreItems]
    .filter((s) => typeof s.snapshotAverage === "number")
    .sort((a, b) => (b.snapshotAverage as number) - (a.snapshotAverage as number))[0];

  if (!best) {
    return (
      <p className="text-[13px] text-[#6B7780] px-1 py-2">
        Once scored, the strongest moment from your transcript will surface here.
      </p>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-[1.625rem_1fr] gap-2 py-2 items-start">
        <span className="w-[1.625rem] h-[1.625rem] rounded-full inline-flex items-center justify-center font-bold text-[10px] bg-gradient-to-br from-[#6B4CD8] to-[#4A2FB0] text-white">
          J
        </span>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B7780]">
            Jamil · AI
          </div>
          <p className="text-[13px] leading-[1.5] text-[#2D3B45] line-clamp-3">{best.question}</p>
        </div>
      </div>
      <div className="grid grid-cols-[1.625rem_1fr] gap-2 py-2 items-start border-t border-[#E1E5E8]">
        <span className="w-[1.625rem] h-[1.625rem] rounded-full inline-flex items-center justify-center font-bold text-[10px] bg-gradient-to-br from-[#FFC454] to-[#F08A3E] text-[#4A2A00]">
          You
        </span>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B7780]">
            You · scored {Math.round(best.snapshotAverage as number)}
          </div>
          <p className="text-[13px] leading-[1.5] text-[#2D3B45] line-clamp-4">
            &ldquo;{best.answer || "(no answer captured)"}&rdquo;
          </p>
        </div>
      </div>
      {transcripts.length > 0 && (
        <div className="mt-2 text-right">
          <a
            href={`#full-transcript-${best.id}`}
            className="text-xs text-[#0E68B3] font-bold hover:underline"
          >
            Full transcript
          </a>
        </div>
      )}
    </div>
  );
}


function PrematureExitState({
  sessionRole,
  sessionCluster,
  transcripts,
  createdAtStr,
  duration,
  retryHref,
}: {
  sessionRole: string | null;
  sessionCluster: string | null;
  transcripts: TranscriptEntry[];
  createdAtStr: string;
  duration: string;
  retryHref: string;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Alert variant="warning" margin="0">
        This session ended before scores could be generated. Your conversation is below — try the
        interview again to get a full scorecard.
      </Alert>

      <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white p-4">
        <h2 className="text-base font-bold text-[#2D3B45]">Session summary</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-4 text-[13px]">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
              Role
            </div>
            <div className="text-[#2D3B45] font-bold mt-0.5">{sessionRole ?? "—"}</div>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
              Cluster
            </div>
            <div className="text-[#2D3B45] font-bold mt-0.5">{sessionCluster ?? "—"}</div>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
              Date
            </div>
            <div className="text-[#2D3B45] font-bold mt-0.5">
              {new Date(createdAtStr).toLocaleDateString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
              Duration
            </div>
            <div className="text-[#2D3B45] font-bold mt-0.5">{duration}</div>
          </div>
        </div>
        <div className="mt-4">
          <Link
            href={retryHref}
            className="inline-flex items-center gap-2 rounded-canvas-md bg-[#0E68B3] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#08538E]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry this interview
          </Link>
        </div>
      </section>

      {transcripts.length > 0 && (
        <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white p-4">
          <h3 className="text-[13px] font-bold uppercase tracking-wider text-[#6B7780] mb-3">
            Conversation captured
          </h3>
          <div className="flex flex-col gap-3 max-h-[32rem] overflow-y-auto">
            {transcripts.map((turn) =>
              turn.role === "user" ? (
                <div key={turn.id} className="border-l-[3px] border-l-[#2B7ABC] pl-3.5 py-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780] mb-1">
                    You
                  </div>
                  <p className="text-[13px] leading-[1.55] text-[#2D3B45]">{turn.text}</p>
                </div>
              ) : (
                <div key={turn.id} className="border-l-[3px] border-l-[#8B959E] pl-3.5 py-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780] mb-1">
                    AI · Jamil
                  </div>
                  <p className="text-[13px] leading-[1.55] text-[#2D3B45]">{turn.text}</p>
                </div>
              ),
            )}
          </div>
        </section>
      )}
    </div>
  );
}


export function ScoreClient(props: ScoreClientProps) {
  const {
    interviewId,
    createdAtStr,
    duration,
    hasScores,
    waitingForCompletion,
    prematureExit,
    latestAverage,
    overallAverage,
    previousAverage,
    userOverallAverage,
    totalUserSessions,
    scoreCount,
    timeline,
    transcripts,
    scoreItems,
    averages,
    userAverages,
    recentSessions,
    sessionCluster,
    sessionRole,
    curriculumClassId,
    curriculumLessonId,
    returnTo,
  } = props;

  const speakingPace = useMemo(() => {
    const userText = transcripts.filter((t) => t.role === "user").map((t) => t.text).join(" ");
    const words = userText.trim().split(/\s+/).filter(Boolean).length;
    const userTurns = transcripts.filter((t) => t.role === "user").length;
    const seconds = Math.max(1, userTurns * 30);
    return Math.round((words / seconds) * 60);
  }, [transcripts]);

  const retryParams = new URLSearchParams();
  if (sessionCluster) retryParams.set("cluster", sessionCluster);
  if (sessionRole) retryParams.set("role", sessionRole);
  const retryHref = `/interview/new${
    retryParams.toString() ? `?${retryParams.toString()}` : ""
  }`;

  const sessionDelta =
    overallAverage !== null && previousAverage !== null
      ? Math.round(overallAverage - previousAverage)
      : null;
  const verdict = verdictFromScore(overallAverage);

  const summaryTitle = summaryHead(overallAverage, sessionDelta);
  const summaryText = summaryBody(averages, scoreItems);

  return (
    <div className="flex flex-col gap-4">
      {hasScores && curriculumClassId && curriculumLessonId ? (
        <CurriculumCompletionTrigger
          toolSessionId={interviewId}
          curriculumClassId={curriculumClassId}
          curriculumLessonId={curriculumLessonId}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#6B7780]">
        <Link href="/interview" className="hover:text-[#0E68B3]">
          AI Interview
        </Link>
        <span aria-hidden>›</span>
        <span className="text-[#2D3B45] font-bold">
          Scorecard · {new Date(createdAtStr).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {curriculumClassId && curriculumLessonId ? (
            <ReturnToLesson className="gap-2" />
          ) : returnTo ? (
            <Link
              href={returnTo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-canvas-sm border border-[#E1E5E8] bg-white text-[13px] font-bold text-[#0E68B3] hover:bg-[#F2F4F4]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </Link>
          ) : null}
        </div>
      </div>

      {prematureExit ? (
        <PrematureExitState
          sessionRole={sessionRole}
          sessionCluster={sessionCluster}
          transcripts={transcripts}
          createdAtStr={createdAtStr}
          duration={duration}
          retryHref={retryHref}
        />
      ) : (
        <>
          <header
            className="relative grid items-center gap-7 overflow-hidden rounded-canvas-lg p-6 text-white"
            style={{
              gridTemplateColumns: "auto 1fr auto",
              background:
                "linear-gradient(135deg, #0F1B2A 0%, #1A2638 55%, #2a1f55 100%)",
              boxShadow:
                "0 12px 32px -16px rgba(15,27,42,0.45), 0 1px 2px rgba(15,27,42,0.06)",
            }}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 95% 15%, rgba(107,76,216,0.5), transparent 45%), radial-gradient(circle at 5% 110%, rgba(14,104,179,0.4), transparent 50%), radial-gradient(circle at 40% 30%, rgba(245,158,11,0.10), transparent 35%)",
              }}
            />
            <ScoreGauge score={overallAverage} />

            <div className="relative min-w-0">
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white/80">
                {waitingForCompletion ? (
                  <>Waiting · scores still streaming</>
                ) : (
                  <>
                    <Sparkles className="w-3 h-3" /> Session · {new Date(createdAtStr).toLocaleString()}
                  </>
                )}
              </div>
              <h1 className="text-[26px] font-bold leading-tight tracking-tight text-white">
                {summaryTitle}
              </h1>
              <p className="mt-2 max-w-[60ch] text-[15px] leading-[1.5] text-white/80">
                {summaryText}
              </p>
              <div className="mt-4 flex flex-wrap gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-white/85">
                  <TrendingUp className="w-3 h-3 text-white/60" />
                  {sessionRole ?? "AI Interview"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-white/85">
                  <Clock className="w-3 h-3 text-white/60" /> {duration}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-white/85">
                  <MessageSquare className="w-3 h-3 text-white/60" /> {scoreCount} question
                  {scoreCount === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-white/85">
                  <FileText className="w-3 h-3 text-white/60" />
                  {transcripts.length} transcript turn{transcripts.length === 1 ? "" : "s"}
                </span>
                {verdict.tone === "good" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(74,222,128,0.45)] bg-[rgba(74,222,128,0.18)] px-2.5 py-1 text-[#B8F0C8]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
                    {verdict.label}
                  </span>
                )}
              </div>
            </div>

            <div className="relative flex flex-col gap-2">
              <Link
                href={retryHref}
                className="inline-flex items-center justify-center gap-2 rounded-canvas-md bg-white px-4 py-2.5 text-[13px] font-bold text-[#0F1B2A] hover:bg-[#F2F4F4]"
              >
                <Play className="w-3.5 h-3.5" />
                Practice again
              </Link>
              <button
                type="button"
                disabled
                title="Coming soon"
                className="inline-flex items-center justify-center gap-2 rounded-canvas-md border border-white/20 bg-white/10 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
              <button
                type="button"
                disabled
                title="Coming soon"
                className="inline-flex items-center justify-center gap-2 rounded-canvas-md border border-white/20 bg-white/10 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share with coach
              </button>
            </div>
          </header>

          {waitingForCompletion && (
            <Alert variant="info" margin="0">
              Scores are still streaming from ElevenLabs. This page will keep updating as they
              arrive.
            </Alert>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard
              accent="#0E68B3"
              label="Session score"
              value={latestAverage !== null ? `${Math.round(latestAverage)}` : "—"}
              unit=" / 100"
              delta={
                sessionDelta !== null
                  ? sessionDelta > 0
                    ? { tone: "up", label: `▲ +${sessionDelta} from last session` }
                    : sessionDelta < 0
                    ? { tone: "down", label: `▼ ${sessionDelta} from last session` }
                    : { tone: "flat", label: "Even with last session" }
                  : { tone: "flat", label: previousAverage === null ? "First session" : "" }
              }
            />
            <KpiCard
              accent="#6B4CD8"
              label="Your average"
              value={userOverallAverage !== null ? `${Math.round(userOverallAverage)}` : "—"}
              unit=" / 100"
              delta={{
                tone: "flat",
                label: `across ${totalUserSessions} session${totalUserSessions === 1 ? "" : "s"}`,
              }}
            />
            <KpiCard
              accent="#03893D"
              label="Questions scored"
              value={`${scoreCount}`}
              unit={scoreItems.length ? ` / ${scoreItems.length}` : ""}
              delta={
                scoreCount > 0
                  ? { tone: "up", label: "all answered" }
                  : { tone: "flat", label: "none yet" }
              }
            />
            <KpiCard
              accent="#F59E0B"
              label="Speaking pace"
              value={`${speakingPace || "—"}`}
              unit=" wpm"
              delta={{ tone: "flat", label: "from transcripts" }}
            />
            <KpiCard
              accent="#E0061F"
              label="Transcript turns"
              value={`${transcripts.length}`}
              unit=""
              delta={{ tone: "flat", label: "captured" }}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] items-start">
            <div className="flex flex-col gap-4 min-w-0">
              <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white p-5 shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#6B7780]">
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full",
                      verdict.tone === "good" && "bg-[#D8F0DD] text-[#03893D]",
                      verdict.tone === "mid" && "bg-[#FEF3C7] text-[#92400E]",
                      verdict.tone === "low" && "bg-[#FCE5D9] text-[#C04400]",
                      verdict.tone === "pending" && "bg-[#F2F4F4] text-[#6B7780]",
                    )}
                  >
                    Verdict
                  </span>
                  <span>{verdict.label}</span>
                </div>
                <h2 className="mt-2 text-[20px] font-bold leading-tight text-[#2D3B45]">
                  {summaryTitle}
                </h2>
                <p className="mt-1.5 text-[14px] leading-[1.55] text-[#2D3B45]">{summaryText}</p>
              </section>

              <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
                <div className="flex items-center justify-between border-b border-[#E1E5E8] px-4 py-3 flex-wrap gap-2">
                  <h3 className="inline-flex items-center gap-2 text-[15px] font-bold text-[#2D3B45]">
                    <TrendingUp className="w-4 h-4 text-[#0E68B3]" />
                    Score trend by question
                  </h3>
                  <div className="flex items-center gap-3 text-[12px] text-[#6B7780]">
                    <span className="inline-flex items-center gap-1.5">
                      <i className="block w-3 h-[3px] rounded-full bg-[#0E68B3]" /> This session
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <i className="block w-3 h-[3px] rounded-full bg-[#9EA6AD]" /> Your avg
                    </span>
                  </div>
                </div>
                <div className="p-4 pb-8">
                  <TrendChart timeline={timeline} userAverage={userOverallAverage} />
                </div>
              </section>

              <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
                <div className="flex items-center justify-between border-b border-[#E1E5E8] px-4 py-3 flex-wrap gap-2">
                  <h3 className="inline-flex items-center gap-2 text-[15px] font-bold text-[#2D3B45]">
                    <ClipboardList className="w-4 h-4 text-[#0E68B3]" />
                    Category breakdown
                  </h3>
                  <span className="text-[12px] text-[#6B7780]">
                    vs. your {totalUserSessions}-session average
                  </span>
                </div>
                <div className="p-5">
                  <CategoryBars averages={averages} userAverages={userAverages} />
                </div>
              </section>

              <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#E1E5E8] px-4 py-3 flex-wrap gap-2">
                  <h3 className="inline-flex items-center gap-2 text-[15px] font-bold text-[#2D3B45]">
                    <MessageSquare className="w-4 h-4 text-[#0E68B3]" />
                    Question-by-question
                  </h3>
                  <span className="text-[12px] text-[#6B7780]">Click a row to expand</span>
                </div>
                <div>
                  {scoreItems.length === 0 ? (
                    <div className="px-4 py-10 text-center text-[13px] text-[#6B7780]">
                      No question scores recorded for this session yet.
                    </div>
                  ) : (
                    scoreItems.map((item, idx) => (
                      <QuestionRow
                        key={item.id}
                        item={item}
                        userAverages={userAverages}
                        defaultOpen={idx === 0}
                      />
                    ))
                  )}
                </div>
              </section>

              {transcripts.length > 0 && (
                <section
                  id={`full-transcript-${interviewId}`}
                  className="rounded-canvas-lg border border-[#E1E5E8] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]"
                >
                  <div className="flex items-center justify-between border-b border-[#E1E5E8] px-4 py-3">
                    <h3 className="inline-flex items-center gap-2 text-[15px] font-bold text-[#2D3B45]">
                      <FileText className="w-4 h-4 text-[#0E68B3]" />
                      Full transcript
                    </h3>
                  </div>
                  <div className="p-4">
                    <div className="flex flex-col gap-3 max-h-[28rem] overflow-y-auto">
                      {transcripts.map((turn) =>
                        turn.role === "user" ? (
                          <div
                            key={turn.id}
                            className="border-l-[3px] border-l-[#2B7ABC] pl-3.5 py-1"
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780] mb-1">
                              You
                            </div>
                            <p className="text-[13px] leading-[1.55] text-[#2D3B45]">{turn.text}</p>
                          </div>
                        ) : (
                          <div
                            key={turn.id}
                            className="border-l-[3px] border-l-[#8B959E] pl-3.5 py-1"
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7780] mb-1">
                              AI · Jamil
                            </div>
                            <p className="text-[13px] leading-[1.55] text-[#2D3B45]">{turn.text}</p>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                </section>
              )}
            </div>

            <div className="flex flex-col gap-4 min-w-0">
              <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
                <div className="flex items-center justify-between border-b border-[#E1E5E8] px-4 py-3">
                  <h3 className="inline-flex items-center gap-2 text-[15px] font-bold text-[#2D3B45]">
                    <Lightbulb className="w-4 h-4 text-[#0E68B3]" />
                    Coach · what to do next
                  </h3>
                </div>
                <div className="p-4 pt-2">
                  <CoachNextSteps scoreItems={scoreItems} averages={averages} />
                </div>
              </section>

              {recentSessions.length > 0 && (
                <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
                  <div className="flex items-center justify-between border-b border-[#E1E5E8] px-4 py-3">
                    <h3 className="inline-flex items-center gap-2 text-[15px] font-bold text-[#2D3B45]">
                      <Clock className="w-4 h-4 text-[#0E68B3]" />
                      Recent sessions
                    </h3>
                  </div>
                  <div className="p-3">
                    <RecentSessionsCard
                      sessions={recentSessions}
                      totalCount={totalUserSessions}
                    />
                  </div>
                </section>
              )}

              <section className="rounded-canvas-lg border border-[#E1E5E8] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
                <div className="flex items-center justify-between border-b border-[#E1E5E8] px-4 py-3">
                  <h3 className="inline-flex items-center gap-2 text-[15px] font-bold text-[#2D3B45]">
                    <FileText className="w-4 h-4 text-[#0E68B3]" />
                    Best moment
                  </h3>
                </div>
                <div className="p-4">
                  <BestMomentCard scoreItems={scoreItems} transcripts={transcripts} />
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}


function KpiCard({
  accent,
  label,
  value,
  unit,
  delta,
}: {
  accent: string;
  label: string;
  value: string;
  unit: string;
  delta: { tone: "up" | "down" | "flat"; label: string };
}) {
  return (
    <div className="relative rounded-canvas-lg border border-[#E1E5E8] bg-white p-3.5 overflow-hidden">
      <div
        aria-hidden
        className="absolute left-0 top-0 bottom-0 w-[3px]"
        style={{ background: accent }}
      />
      <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B7780]">
        {label}
      </div>
      <div className="mt-0.5 text-[24px] font-bold leading-[1.05] text-[#2D3B45] tracking-tight tabular-nums">
        {value}
        <span className="text-xs text-[#6B7780] font-normal tracking-normal">{unit}</span>
      </div>
      {delta.label && (
        <div
          className={cn(
            "mt-0.5 text-[11px] font-bold",
            delta.tone === "up" && "text-[#03893D]",
            delta.tone === "down" && "text-[#C04400]",
            delta.tone === "flat" && "text-[#6B7780]",
          )}
        >
          {delta.label}
        </div>
      )}
    </div>
  );
}
