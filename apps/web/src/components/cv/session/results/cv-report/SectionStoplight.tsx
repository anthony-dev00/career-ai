"use client";

/**
 * Section stoplight — the CarFax-style section index.
 *
 * 12 chips in a single wrap row. Each chip:
 *   - Section icon + name
 *   - Score badge (or "—" if not detected)
 *   - Left border tinted with the section's category tone
 *   - Click → smooth-scroll to that section's detail card below
 *
 * Above the chip row: a one-sentence headline summary like
 * "9 sections detected · 5 clean · 4 need work".
 */

import { cn } from "@/lib/utils";
import type { CVAnalysisBundle } from "@/types/cv";

import { categoryFromScore, sectionScoreOf, toneHex } from "./helpers";
import { SECTION_META, SECTION_ORDER, type SectionKey } from "./types";

type ChipState = {
  key: SectionKey;
  label: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  present: boolean;
  score: number | null;
  flags: number;
  recs: number;
  tone: ReturnType<typeof categoryFromScore>;
};

export function SectionStoplight({
  bundle,
}: {
  bundle: CVAnalysisBundle | undefined;
}) {
  const chips: ChipState[] = SECTION_ORDER.map((key) => {
    const meta = SECTION_META[key];
    const node = bundle?.[key] as
      | { ats_flags?: string[]; recommendations?: unknown[] }
      | null;
    const present = Boolean(node);
    const score = sectionScoreOf(bundle, key);
    const flags = node?.ats_flags?.length ?? 0;
    const recs = node?.recommendations?.length ?? 0;
    // A section is "clean" when present, score >= 70, no flags.
    const tone = !present
      ? ("none" as const)
      : flags === 0 && score !== null && score >= 70
        ? ("strong" as const)
        : categoryFromScore(score);
    return {
      key,
      label: meta.label,
      Icon: meta.Icon,
      present,
      score,
      flags,
      recs,
      tone,
    };
  });

  const detected = chips.filter((c) => c.present).length;
  const clean = chips.filter(
    (c) => c.present && c.tone === "strong",
  ).length;
  const needsWork = chips.filter(
    (c) => c.present && (c.tone === "watch" || c.tone === "focus"),
  ).length;
  const missing = chips.filter((c) => !c.present).length;

  return (
    <section className="rounded-lg border border-[#E8EAEC] bg-white">
      <div className="border-b border-[#E8EAEC] px-6 py-4">
        <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
          Section index
        </h2>
        <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">
          <span className="font-semibold text-[#2D3B45]">{detected}</span>{" "}
          of {SECTION_ORDER.length} sections detected.{" "}
          {clean > 0 ? (
            <>
              <span className="font-semibold text-[#0B7B3E]">{clean}</span>{" "}
              clean
              {needsWork > 0 ? " · " : "."}
            </>
          ) : null}
          {needsWork > 0 ? (
            <>
              <span className="font-semibold text-[#CF4A00]">{needsWork}</span>{" "}
              need work
              {missing > 0 ? " · " : "."}
            </>
          ) : null}
          {missing > 0 ? (
            <>
              <span className="font-semibold text-[#6B7280]">{missing}</span>{" "}
              missing.
            </>
          ) : null}
          {" "}Click any chip to jump to its detail.
        </p>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {chips.map((c) => (
            <StoplightChip key={c.key} chip={c} />
          ))}
        </div>
      </div>
    </section>
  );
}

function StoplightChip({ chip }: { chip: ChipState }) {
  const { key, label, Icon, present, score, flags, tone } = chip;
  const tint = toneHex(tone);
  const labelColor =
    tone === "strong"
      ? "#0B7B3E"
      : tone === "watch"
        ? "#CF4A00"
        : tone === "focus"
          ? "#C7000A"
          : "#6B7280";

  return (
    <a
      href={`#scout-section-${key}`}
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
      <div className="flex shrink-0 items-center gap-1.5">
        {flags > 0 ? (
          <span
            className="rounded bg-[#FCE4E5] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#A8323F]"
            title={`${flags} robot snag${flags === 1 ? "" : "s"}`}
          >
            {flags}
          </span>
        ) : null}
        <span
          className="rounded-md px-2 py-0.5 text-[13px] font-semibold tabular-nums"
          style={{
            color: labelColor,
            backgroundColor: present ? `${tint}1A` : "#F8F9FA",
          }}
        >
          {score === null ? "—" : score}
        </span>
      </div>
    </a>
  );
}
