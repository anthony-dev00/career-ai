"use client";

import { cn } from "@/lib/utils";

import { FieldLabel } from "./atoms";
import { priorityClass, type RecRow } from "./helpers";

/**
 * Big recommendation card. Used by Quick wins / Medium lift / Deep work lanes
 * AND inside each section card's "Coach notes for this section" drawer.
 */
export function RecCard({
  rec,
  rank,
}: {
  rec: RecRow;
  rank?: number;
}) {
  return (
    <article className="rounded-lg border border-[#E8EAEC] bg-white p-5">
      <div className="flex items-start gap-4">
        {typeof rank === "number" ? (
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[#0056D2] text-[15px] font-bold tabular-nums text-white">
            {rank}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[18px] font-semibold leading-snug text-[#2D3B45]">
              {rec.title}
            </span>
            {rec.priority ? (
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em]",
                  priorityClass(rec.priority),
                )}
              >
                {rec.priority}
              </span>
            ) : null}
            {rec.effort ? (
              <span className="rounded-md border border-[#C7CDD1] px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7780]">
                {rec.effort} effort
              </span>
            ) : null}
            {rec.impact ? (
              <span className="rounded-md border border-[#C7CDD1] px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7780]">
                {rec.impact} impact
              </span>
            ) : null}
          </div>
          <div className="mt-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#9AA3AD]">
            {rec.sectionLabel}
          </div>
          <p className="mt-3 text-[15px] leading-relaxed text-[#2D3B45]">
            {rec.action}
          </p>
          {rec.rationale ? (
            <p className="mt-2.5 text-[14px] leading-relaxed text-[#6B7280]">
              <span className="font-semibold text-[#2D3B45]">Why: </span>
              {rec.rationale}
            </p>
          ) : null}
          {rec.evidence && rec.evidence.length > 0 ? (
            <div className="mt-3 space-y-1.5">
              <FieldLabel>Evidence from your CV</FieldLabel>
              <ul className="space-y-1.5">
                {rec.evidence.map((ev, ei) => (
                  <li
                    key={ei}
                    className="rounded-md border border-[#E8EAEC] bg-[#F8F9FA] px-3 py-2 text-[13px] leading-snug text-[#6B7280]"
                  >
                    {ev}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {rec.example_fix ? (
            <div className="mt-3 space-y-1.5">
              <FieldLabel>Try writing it like this</FieldLabel>
              <div className="rounded-md border border-[#9CC5E6] bg-[#EDF5FC] p-3 text-[14px] leading-relaxed text-[#2D3B45]">
                {rec.example_fix}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
