"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import type { ScoreField, ScoreAverages } from "@/lib/interview-metrics";

import { useCountUp } from "@/components/cv/session/results/cv-report/atoms";
import { categoryFromScore, toneHex } from "./helpers";
import { DIMENSION_META, DIMENSION_ORDER } from "./types";

export type DimensionComments = Partial<Record<ScoreField, string[]>>;

export function DimensionDiagnostics({
  averages,
  comments,
}: {
  averages: ScoreAverages;
  comments: DimensionComments;
}) {
  const presentFields = useMemo(
    () =>
      DIMENSION_ORDER.filter((f) => {
        const has = averages[f] !== null;
        const hasComment = (comments[f]?.length ?? 0) > 0;
        return has || hasComment;
      }),
    [averages, comments],
  );

  const [open, setOpen] = useState<Record<ScoreField, boolean>>(
    {} as Record<ScoreField, boolean>,
  );

  const toggle = useCallback((field: ScoreField) => {
    setOpen((p) => ({ ...p, [field]: !p[field] }));
  }, []);

  const expandAll = useCallback(() => {
    const next = {} as Record<ScoreField, boolean>;
    for (const f of presentFields) next[f] = true;
    setOpen(next);
  }, [presentFields]);

  const collapseAll = useCallback(
    () => setOpen({} as Record<ScoreField, boolean>),
    [],
  );

  useEffect(() => {
    function applyHash() {
      const hash = typeof window !== "undefined" ? window.location.hash : "";
      const m = hash.match(/^#scout-dimension-(\w+)$/);
      if (!m) return;
      const key = m[1] as ScoreField;
      if (!DIMENSION_ORDER.includes(key)) return;
      setOpen((p) => (p[key] ? p : { ...p, [key]: true }));
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  const openCount = presentFields.filter((f) => open[f]).length;

  return (
    <section className="rounded-lg border border-[#E8EAEC] bg-white">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E8EAEC] px-6 py-4">
        <div>
          <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
            Dimension diagnostics
          </h2>
          <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">
            <span className="font-semibold text-[#2D3B45]">
              {presentFields.length}
            </span>{" "}
            dimension{presentFields.length === 1 ? "" : "s"} with detail. Click
            any row for coach notes pulled from every scored answer.
          </p>
        </div>
        <button
          type="button"
          onClick={openCount === presentFields.length ? collapseAll : expandAll}
          className="inline-flex items-center gap-2 rounded-md border border-[#E8EAEC] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#2D3B45] transition-colors hover:bg-[#F8F9FA]"
        >
          {openCount === presentFields.length ? "Collapse all" : "Expand all"}
        </button>
      </header>

      <div className="space-y-3 p-6">
        {presentFields.length === 0 ? (
          <p className="px-2 text-[13px] text-[#6B7280]">
            No dimension scores were recorded for this session.
          </p>
        ) : (
          presentFields.map((field) => (
            <DimensionRow
              key={field}
              field={field}
              score={averages[field]}
              comments={comments[field] ?? []}
              isOpen={Boolean(open[field])}
              onToggle={() => toggle(field)}
            />
          ))
        )}
      </div>
    </section>
  );
}

function DimensionRow({
  field,
  score,
  comments,
  isOpen,
  onToggle,
}: {
  field: ScoreField;
  score: number | null;
  comments: string[];
  isOpen: boolean;
  onToggle: () => void;
}) {
  const meta = DIMENSION_META[field];
  const cat = categoryFromScore(score);
  const tint = toneHex(cat);
  const animated = useCountUp(isOpen ? score : null);

  return (
    <div
      id={`scout-dimension-${field}`}
      className="overflow-hidden rounded-md border border-[#E8EAEC] bg-white"
      style={{ borderLeftColor: tint, borderLeftWidth: 4 }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F8F9FA]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <meta.Icon className="size-5 shrink-0 text-[#2D3B45]" aria-hidden />
          <div>
            <p className="text-[14px] font-semibold text-[#2D3B45]">
              {meta.label}
            </p>
            <p className="text-[12px] leading-snug text-[#6B7280]">
              {meta.hint}
            </p>
          </div>
        </div>
        <span
          className="rounded-md px-2 py-1 text-[13px] font-semibold tabular-nums"
          style={{
            color: tint,
            backgroundColor: `${tint}1A`,
          }}
        >
          {score === null ? "—" : `${Math.round(score)}/100`}
        </span>
      </button>

      {isOpen ? (
        <div className="space-y-3 border-t border-[#E8EAEC] bg-[#FAFBFC] px-5 py-4">
          {score !== null ? (
            <div>
              <div className="flex items-center justify-between text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                <span>Average</span>
                <span
                  className="tabular-nums"
                  style={{ color: tint }}
                >
                  {animated === null ? "—" : `${Math.round(animated)}/100`}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EDEEF0]">
                <div
                  className="h-full rounded-full transition-[width] duration-700"
                  style={{
                    width: `${Math.max(0, Math.min(100, score))}%`,
                    backgroundColor: tint,
                  }}
                />
              </div>
            </div>
          ) : null}
          {comments.length > 0 ? (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                Coach notes
              </p>
              <ul className="mt-2 space-y-1.5">
                {comments.map((c, i) => (
                  <li
                    key={i}
                    className={cn(
                      "rounded border border-[#E8EAEC] bg-white px-3 py-2 text-[13px] leading-relaxed text-[#2D3B45]",
                    )}
                  >
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-[13px] text-[#6B7280]">
              No coach comments captured for this dimension.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
