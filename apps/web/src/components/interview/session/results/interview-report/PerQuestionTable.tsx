"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ScoreField } from "@/lib/interview-metrics";

import { categoryFromScore, toneHex } from "./helpers";
import { DIMENSION_META, DIMENSION_ORDER } from "./types";

export type PerQuestionRow = {
  id: string;
  index: number;
  question: string;
  answer: string;
  createdAt: Date | string;
  snapshotAvg: number | null;
  details: Array<{
    field: ScoreField;
    score: number | null;
    comment: string | null;
  }>;
};

type SortKey = "index" | "avg";

export function PerQuestionTable({ rows }: { rows: PerQuestionRow[] }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [sort, setSort] = useState<SortKey>("index");
  const [dir, setDir] = useState<"asc" | "desc">("asc");

  const sorted = useMemo(() => {
    const arr = [...rows];
    arr.sort((a, b) => {
      let cmp = 0;
      if (sort === "index") cmp = a.index - b.index;
      else cmp = (a.snapshotAvg ?? -1) - (b.snapshotAvg ?? -1);
      return dir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [rows, sort, dir]);

  function toggleSort(next: SortKey) {
    if (sort === next) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSort(next);
      setDir(next === "avg" ? "asc" : "asc");
    }
  }

  const totalExpanded = Object.values(expanded).filter(Boolean).length;
  const allExpanded = totalExpanded === sorted.length && sorted.length > 0;

  if (rows.length === 0) {
    return (
      <section className="rounded-lg border border-[#E8EAEC] bg-white">
        <header className="border-b border-[#E8EAEC] px-6 py-4">
          <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
            Per-question findings
          </h2>
        </header>
        <div className="px-6 py-8 text-center text-[14px] text-[#6B7280]">
          No question scores were recorded for this session.
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-[#E8EAEC] bg-white">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E8EAEC] px-6 py-4">
        <div>
          <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
            Per-question findings
          </h2>
          <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">
            <span className="font-semibold text-[#2D3B45]">{rows.length}</span>{" "}
            question{rows.length === 1 ? "" : "s"} scored. Click any row to
            unpack the eight-dimension breakdown.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (allExpanded) setExpanded({});
            else {
              const next: Record<string, boolean> = {};
              for (const r of sorted) next[r.id] = true;
              setExpanded(next);
            }
          }}
          className="inline-flex items-center gap-2 rounded-md border border-[#E8EAEC] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#2D3B45] transition-colors hover:bg-[#F8F9FA]"
        >
          {allExpanded ? "Collapse all" : "Expand all"}
        </button>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left">
          <thead className="bg-[#F8F9FA] text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
            <tr>
              <th className="w-12 px-4 py-3" aria-label="expand" />
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort("index")}
                  className="inline-flex items-center gap-1.5"
                >
                  Q#
                  <ChevronDown
                    className={cn(
                      "size-3.5 transition-transform",
                      sort === "index" && dir === "desc" ? "rotate-180" : "",
                      sort === "index" ? "opacity-100" : "opacity-30",
                    )}
                  />
                </button>
              </th>
              <th className="px-4 py-3">Question</th>
              <th className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("avg")}
                  className="inline-flex items-center gap-1.5"
                >
                  Avg
                  <ChevronDown
                    className={cn(
                      "size-3.5 transition-transform",
                      sort === "avg" && dir === "desc" ? "rotate-180" : "",
                      sort === "avg" ? "opacity-100" : "opacity-30",
                    )}
                  />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const isOpen = Boolean(expanded[r.id]);
              const cat = categoryFromScore(r.snapshotAvg);
              const tint = toneHex(cat);
              return (
                <RowGroup
                  key={r.id}
                  r={r}
                  isOpen={isOpen}
                  tint={tint}
                  onToggle={() =>
                    setExpanded((p) => ({ ...p, [r.id]: !p[r.id] }))
                  }
                />
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RowGroup({
  r,
  isOpen,
  tint,
  onToggle,
}: {
  r: PerQuestionRow;
  isOpen: boolean;
  tint: string;
  onToggle: () => void;
}) {
  const score = r.snapshotAvg;
  return (
    <>
      <tr
        onClick={onToggle}
        className="cursor-pointer border-t border-[#E8EAEC] transition-colors hover:bg-[#F8F9FA]"
      >
        <td className="px-4 py-3">
          <ChevronDown
            className={cn(
              "size-4 text-[#6B7280] transition-transform",
              isOpen ? "rotate-180" : "",
            )}
          />
        </td>
        <td className="px-4 py-3">
          <span className="rounded bg-[#EDEEF0] px-2 py-1 text-[12px] font-semibold tabular-nums text-[#2D3B45]">
            Q{r.index}
          </span>
        </td>
        <td className="px-4 py-3">
          <p className="line-clamp-2 max-w-[44ch] text-[14px] font-semibold leading-snug text-[#2D3B45]">
            {r.question}
          </p>
        </td>
        <td className="px-4 py-3 text-right">
          <span
            className="inline-flex items-center justify-end rounded-md px-2 py-1 text-[13px] font-semibold tabular-nums"
            style={{ color: tint, backgroundColor: `${tint}1A` }}
          >
            {score === null ? "Pending" : `${Math.round(score)}/100`}
          </span>
        </td>
      </tr>
      {isOpen ? (
        <tr className="border-t border-[#E8EAEC] bg-[#FAFBFC]">
          <td colSpan={4} className="px-6 py-5">
            <div className="space-y-4">
              <div className="rounded-md border border-[#E8EAEC] bg-white px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                  Your answer
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[#2D3B45]">
                  {r.answer}
                </p>
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                {DIMENSION_ORDER.map((field) => {
                  const detail = r.details.find((d) => d.field === field);
                  const value = detail?.score ?? null;
                  const meta = DIMENSION_META[field];
                  const cat = categoryFromScore(value);
                  const color = toneHex(cat);
                  return (
                    <div
                      key={field}
                      className="rounded-md border border-[#E8EAEC] bg-white px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#2D3B45]">
                          <meta.Icon
                            className="size-3.5 text-[#6B7280]"
                            aria-hidden
                          />
                          {meta.label}
                        </span>
                        <span
                          className="text-[12px] font-semibold tabular-nums"
                          style={{
                            color: value === null ? "#6B7280" : color,
                          }}
                        >
                          {value === null
                            ? "—"
                            : `${Math.round(value)}/100`}
                        </span>
                      </div>
                      {detail?.comment ? (
                        <p className="mt-1 text-[12px] leading-snug text-[#6B7280]">
                          {detail.comment}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
