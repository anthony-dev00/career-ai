"use client";

import { cn } from "@/lib/utils";
import type { ScoreField, ScoreAverages } from "@/lib/interview-metrics";

import { categoryFromScore, toneHex } from "./helpers";
import { DIMENSION_META, DIMENSION_ORDER } from "./types";

type Chip = {
  field: ScoreField;
  label: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  score: number | null;
  tone: ReturnType<typeof categoryFromScore>;
};

export function DimensionStoplight({
  averages,
}: {
  averages: ScoreAverages;
}) {
  const chips: Chip[] = DIMENSION_ORDER.map((field) => {
    const meta = DIMENSION_META[field];
    const score = averages[field];
    return {
      field,
      label: meta.label,
      Icon: meta.Icon,
      score,
      tone: categoryFromScore(score),
    };
  });

  const scored = chips.filter((c) => c.score !== null).length;
  const strong = chips.filter((c) => c.tone === "strong").length;
  const watch = chips.filter((c) => c.tone === "watch").length;
  const focus = chips.filter((c) => c.tone === "focus").length;

  return (
    <section className="rounded-lg border border-[#E8EAEC] bg-white">
      <div className="border-b border-[#E8EAEC] px-6 py-4">
        <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
          Dimension index
        </h2>
        <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">
          <span className="font-semibold text-[#2D3B45]">{scored}</span> of{" "}
          {DIMENSION_ORDER.length} dimensions scored.{" "}
          {strong > 0 ? (
            <>
              <span className="font-semibold text-[#0B7B3E]">{strong}</span>{" "}
              strong{watch + focus > 0 ? " · " : "."}
            </>
          ) : null}
          {watch > 0 ? (
            <>
              <span className="font-semibold text-[#CF4A00]">{watch}</span>{" "}
              watch{focus > 0 ? " · " : "."}
            </>
          ) : null}
          {focus > 0 ? (
            <>
              <span className="font-semibold text-[#C7000A]">{focus}</span>{" "}
              need work.
            </>
          ) : null}{" "}
          Click any chip to jump to its detail.
        </p>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {chips.map((c) => (
            <StoplightChip key={c.field} chip={c} />
          ))}
        </div>
      </div>
    </section>
  );
}

function StoplightChip({ chip }: { chip: Chip }) {
  const { field, label, Icon, score, tone } = chip;
  const tint = toneHex(tone);
  const labelColor =
    tone === "strong"
      ? "#0B7B3E"
      : tone === "watch"
        ? "#CF4A00"
        : tone === "focus"
          ? "#C7000A"
          : "#6B7280";
  const present = score !== null;

  return (
    <a
      href={`#scout-dimension-${field}`}
      className={cn(
        "group relative flex items-center justify-between gap-2 overflow-hidden rounded-md border bg-white px-3 py-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
        present ? "border-[#E8EAEC]" : "border-dashed border-[#C7CDD1] opacity-70",
      )}
      style={{ borderLeftColor: tint, borderLeftWidth: 4 }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Icon
          className="size-4 shrink-0"
          style={{ color: present ? "#2D3B45" : "#9AA3AD" }}
          aria-hidden
        />
        <span
          className={cn(
            "truncate text-[14px] font-semibold",
            present ? "text-[#2D3B45]" : "text-[#9AA3AD]",
          )}
        >
          {label}
        </span>
      </div>
      <span
        className="rounded-md px-2 py-0.5 text-[13px] font-semibold tabular-nums"
        style={{
          color: labelColor,
          backgroundColor: present ? `${tint}1A` : "#F8F9FA",
        }}
      >
        {score === null ? "—" : Math.round(score)}
      </span>
    </a>
  );
}
