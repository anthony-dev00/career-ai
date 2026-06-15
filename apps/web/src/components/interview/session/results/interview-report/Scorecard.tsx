"use client";

import { cn } from "@/lib/utils";

import { useCountUp } from "@/components/cv/session/results/cv-report/atoms";
import { categoryFromScore, toneHex } from "./helpers";

export function InterviewScorecard({
  content,
  technical,
  structure,
  confidence,
  talkRatio,
  avgAnswerChars,
}: {
  content: number | null;
  technical: number | null;
  structure: number | null;
  confidence: number | null;
  talkRatio: number | null;
  avgAnswerChars: number | null;
}) {
  return (
    <section className="rounded-lg border border-[#E8EAEC] bg-white">
      <header className="border-b border-[#E8EAEC] px-6 py-4">
        <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
          Scorecard
        </h2>
        <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">
          The four headline dimensions that move your overall score the most.
          Each is 0–100. Higher is better.
        </p>
      </header>

      <div className="p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Tile
            label="Content"
            hint="Relevance & depth of answers."
            value={content}
          />
          <Tile
            label="Technical depth"
            hint="Accuracy of technical knowledge."
            value={technical}
          />
          <Tile
            label="Behavioral structure"
            hint="STAR framing for behavioral answers."
            value={structure}
          />
          <Tile
            label="Confidence"
            hint="Composure & decisiveness."
            value={confidence}
          />
        </div>

        <BonusRow talkRatio={talkRatio} avgAnswerChars={avgAnswerChars} />
      </div>
    </section>
  );
}

function Tile({
  label,
  hint,
  value,
}: {
  label: string;
  hint: string;
  value: number | null;
}) {
  const cat = categoryFromScore(value);
  const tone = toneHex(cat);
  const word =
    cat === "strong"
      ? "Strong"
      : cat === "watch"
        ? "Watch"
        : cat === "focus"
          ? "Needs work"
          : "Not scored";
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  const animated = useCountUp(value);

  return (
    <article className="rounded-lg border border-[#E8EAEC] bg-white p-5">
      <div className="space-y-1">
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
          {label}
        </p>
        <p className="text-[13px] leading-snug text-[#9AA3AD]">{hint}</p>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-3">
        <span
          className="text-[40px] font-semibold leading-none tabular-nums tracking-tight"
          style={{ color: value === null ? "#9AA3AD" : tone }}
        >
          {animated === null ? "—" : Math.round(animated)}
        </span>
        <span className="text-[14px] font-medium text-[#9AA3AD]">/100</span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EDEEF0]">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{ width: `${pct}%`, backgroundColor: tone }}
        />
      </div>

      <p
        className="mt-3 text-[14px] font-semibold"
        style={{ color: value === null ? "#9AA3AD" : tone }}
      >
        {word}
      </p>
    </article>
  );
}

function BonusRow({
  talkRatio,
  avgAnswerChars,
}: {
  talkRatio: number | null;
  avgAnswerChars: number | null;
}) {
  const answerTone =
    avgAnswerChars === null
      ? "neutral"
      : avgAnswerChars > 1200 || avgAnswerChars < 200
        ? "warn"
        : "good";
  const answerHint =
    avgAnswerChars === null
      ? "Not scored yet"
      : avgAnswerChars > 1200
        ? "Long — tighten to ~90 sec."
        : avgAnswerChars < 200
          ? "Short — add one example."
          : "On target.";

  const ratioTone =
    talkRatio === null
      ? "neutral"
      : talkRatio < 40 || talkRatio > 75
        ? "warn"
        : "good";
  const ratioHint =
    talkRatio === null
      ? "Not scored yet"
      : talkRatio < 40
        ? "Fill more airtime."
        : talkRatio > 75
          ? "Leave room for follow-ups."
          : "Balanced exchange.";

  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-md border border-[#E8EAEC] bg-[#F8F9FA] px-5 py-3">
      <div className="flex items-center gap-3">
        <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
          Talk ratio
        </span>
        <span
          className={cn(
            "inline-flex items-center rounded-md px-2 py-1 text-[14px] font-semibold tabular-nums",
            ratioTone === "good"
              ? "bg-[#E4F2E8] text-[#0B7B3E]"
              : ratioTone === "warn"
                ? "bg-[#FFEDDA] text-[#CF4A00]"
                : "bg-[#EDEEF0] text-[#6B7280]",
          )}
        >
          {talkRatio === null ? "—" : `${talkRatio}/${100 - talkRatio}`}
        </span>
        <span className="text-[13px] text-[#6B7280]">{ratioHint}</span>
      </div>

      <span className="hidden h-5 w-px bg-[#E8EAEC] sm:inline-block" aria-hidden />

      <div className="flex items-center gap-3">
        <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
          Avg answer
        </span>
        <span
          className={cn(
            "inline-flex items-center rounded-md px-2 py-1 text-[14px] font-semibold tabular-nums",
            answerTone === "good"
              ? "bg-[#E4F2E8] text-[#0B7B3E]"
              : answerTone === "warn"
                ? "bg-[#FFEDDA] text-[#CF4A00]"
                : "bg-[#EDEEF0] text-[#6B7280]",
          )}
        >
          {avgAnswerChars === null ? "—" : `${avgAnswerChars} ch`}
        </span>
        <span className="text-[13px] text-[#6B7280]">{answerHint}</span>
      </div>
    </div>
  );
}
