"use client";

/**
 * Findings table — replaces the Quick wins / Medium lift / Deep work lanes.
 *
 * One sortable, filterable table with all recommendations. Rows are
 * collapsed by default and one-line scannable. Tap a row to expand the
 * full detail drawer inline (rationale, evidence, rewrite, action button).
 *
 * Filter chips above the table let users scope by effort (5 min /
 * 20–40 min / 1+ hour). Sort defaults to priority (critical first).
 *
 * Designed for CarFax-style scannability: kid reads top down, sees what
 * matters in 30 seconds, drills only the rows they want.
 */

import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, Zap, Wrench, Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";

import { FieldLabel } from "./atoms";
import { effortBucket, priorityWeight, type RecRow } from "./helpers";
import { SECTION_META } from "./types";

type EffortFilter = "all" | "quick" | "moderate" | "deep";

const EFFORT_LABEL: Record<Exclude<EffortFilter, "all">, string> = {
  quick: "5 min",
  moderate: "20–40 min",
  deep: "1+ hour",
};

const EFFORT_ICON: Record<Exclude<EffortFilter, "all">, React.ComponentType<React.SVGProps<SVGSVGElement>>> = {
  quick: Zap,
  moderate: Wrench,
  deep: Sparkles,
};

export function FindingsTable({
  recs,
  onOpenInBuilder,
}: {
  recs: RecRow[];
  onOpenInBuilder?: () => void;
}) {
  const [filter, setFilter] = useState<EffortFilter>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { all: recs.length, quick: 0, moderate: 0, deep: 0 };
    for (const r of recs) c[effortBucket(r)]++;
    return c;
  }, [recs]);

  const visible = useMemo(() => {
    const filtered =
      filter === "all" ? recs : recs.filter((r) => effortBucket(r) === filter);
    return filtered
      .slice()
      .sort((a, b) => priorityWeight(a.priority) - priorityWeight(b.priority));
  }, [recs, filter]);

  if (recs.length === 0) {
    return (
      <section className="rounded-lg border border-[#E8EAEC] bg-white">
        <header className="border-b border-[#E8EAEC] px-6 py-4">
          <h2 className="text-[20px] font-semibold leading-tight text-[#2D3B45]">
            Findings
          </h2>
          <p className="mt-1 text-[14px] text-[#6B7280]">
            Nothing to fix — your CV passed every check.
          </p>
        </header>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-[#E8EAEC] bg-white">
      <header className="border-b border-[#E8EAEC] px-6 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-semibold leading-tight text-[#2D3B45]">
              Findings
            </h2>
            <p className="mt-1 text-[14px] text-[#6B7280]">
              <span className="font-semibold text-[#2D3B45]">{recs.length}</span>{" "}
              {recs.length === 1 ? "edit" : "edits"} to make, ranked by impact.
              Click any row for details.
            </p>
          </div>
        </div>

        {/* Effort filter chips */}
        <div className="mt-4 flex flex-wrap gap-2">
          <FilterChip
            label="All"
            count={counts.all}
            active={filter === "all"}
            onClick={() => setFilter("all")}
          />
          <FilterChip
            label={`Quick wins · ${EFFORT_LABEL.quick}`}
            icon={EFFORT_ICON.quick}
            count={counts.quick}
            active={filter === "quick"}
            onClick={() => setFilter("quick")}
            disabled={counts.quick === 0}
          />
          <FilterChip
            label={`Medium · ${EFFORT_LABEL.moderate}`}
            icon={EFFORT_ICON.moderate}
            count={counts.moderate}
            active={filter === "moderate"}
            onClick={() => setFilter("moderate")}
            disabled={counts.moderate === 0}
          />
          <FilterChip
            label={`Deep work · ${EFFORT_LABEL.deep}`}
            icon={EFFORT_ICON.deep}
            count={counts.deep}
            active={filter === "deep"}
            onClick={() => setFilter("deep")}
            disabled={counts.deep === 0}
          />
        </div>
      </header>

      <ul className="divide-y divide-[#E8EAEC]">
        {visible.map((rec, i) => {
          const id = `${rec.section}-${i}`;
          const isOpen = expanded === id;
          return (
            <li key={id}>
              <FindingRow
                rec={rec}
                rank={i + 1}
                isOpen={isOpen}
                onToggle={() => setExpanded(isOpen ? null : id)}
                onOpenInBuilder={onOpenInBuilder}
              />
            </li>
          );
        })}
      </ul>

      {visible.length === 0 ? (
        <div className="px-6 py-8 text-center text-[14px] text-[#9AA3AD]">
          No findings in this bucket.
        </div>
      ) : null}
    </section>
  );
}

function FilterChip({
  label,
  icon: Icon,
  count,
  active,
  onClick,
  disabled,
}: {
  label: string;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  count: number;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors",
        active
          ? "border-[#0056D2] bg-[#EDF5FC] text-[#0056D2]"
          : disabled
            ? "border-[#E8EAEC] bg-[#F8F9FA] text-[#9AA3AD] cursor-not-allowed"
            : "border-[#E8EAEC] bg-white text-[#2D3B45] hover:bg-[#F8F9FA]",
      )}
    >
      {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
      {label}
      <span
        className={cn(
          "inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
          active
            ? "bg-[#0056D2] text-white"
            : "bg-[#EDEEF0] text-[#6B7280]",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function FindingRow({
  rec,
  rank,
  isOpen,
  onToggle,
  onOpenInBuilder,
}: {
  rec: RecRow;
  rank: number;
  isOpen: boolean;
  onToggle: () => void;
  onOpenInBuilder?: () => void;
}) {
  const SectionIcon = SECTION_META[rec.section].Icon;
  const bucket = effortBucket(rec);
  const EffortIcon = EFFORT_ICON[bucket];
  const impactDot =
    rec.priority === "critical" || rec.priority === "high"
      ? "#C7000A"
      : rec.priority === "medium"
        ? "#CF4A00"
        : rec.priority === "low"
          ? "#0770A3"
          : "#9AA3AD";

  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          "flex w-full items-center gap-4 px-6 py-4 text-left transition-colors",
          isOpen ? "bg-[#F8F9FA]" : "hover:bg-[#F8F9FA]",
        )}
        aria-expanded={isOpen}
      >
        {/* Rank */}
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#EDEEF0] text-[12px] font-bold tabular-nums text-[#2D3B45]">
          {rank}
        </span>

        {/* Title + meta */}
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-semibold leading-snug text-[#2D3B45]">
            {rec.title}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-[12px] text-[#6B7280]">
            <span className="inline-flex items-center gap-1.5">
              <SectionIcon className="size-3.5" aria-hidden />
              <span className="font-medium">{rec.sectionLabel}</span>
            </span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block size-2 rounded-full"
                style={{ backgroundColor: impactDot }}
                aria-hidden
              />
              <span className="font-medium capitalize">
                {rec.priority ?? "—"} impact
              </span>
            </span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1.5">
              <EffortIcon className="size-3.5" aria-hidden />
              <span className="font-medium">{EFFORT_LABEL[bucket]}</span>
            </span>
          </div>
        </div>

        {/* Chevron */}
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-[#6B7280] transition-transform",
            isOpen && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {/* Drawer */}
      {isOpen ? (
        <div className="space-y-4 border-t border-[#E8EAEC] bg-[#F8F9FA] px-6 py-5">
          <p className="text-[15px] leading-relaxed text-[#2D3B45]">
            {rec.action}
          </p>
          {rec.rationale ? (
            <div className="space-y-1.5">
              <FieldLabel>Why this matters</FieldLabel>
              <p className="text-[14px] leading-relaxed text-[#6B7280]">
                {rec.rationale}
              </p>
            </div>
          ) : null}
          {rec.evidence && rec.evidence.length > 0 ? (
            <div className="space-y-1.5">
              <FieldLabel>What&apos;s there now</FieldLabel>
              <ul className="space-y-1.5">
                {rec.evidence.map((ev, ei) => (
                  <li
                    key={ei}
                    className="rounded-md border border-[#E8EAEC] bg-white px-3 py-2 text-[13px] leading-snug text-[#6B7280]"
                  >
                    {ev}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {rec.example_fix ? (
            <div className="space-y-1.5">
              <FieldLabel>Try writing this</FieldLabel>
              <div className="rounded-md border border-[#9CC5E6] bg-[#EDF5FC] p-3 text-[14px] leading-relaxed text-[#2D3B45]">
                {rec.example_fix}
              </div>
            </div>
          ) : null}
          {onOpenInBuilder ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onOpenInBuilder}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0056D2] px-4 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[#003E9C]"
              >
                Open in builder
                <ArrowRight className="size-3.5" aria-hidden />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
