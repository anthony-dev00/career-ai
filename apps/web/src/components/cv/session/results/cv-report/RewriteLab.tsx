"use client";

import { FieldLabel, Panel } from "./atoms";
import type { RecRow } from "./helpers";

export function RewriteLab({ rewrites }: { rewrites: RecRow[] }) {
  if (rewrites.length === 0) {
    return (
      <Panel
        title="Rewrite lab"
        subtitle="No worked examples emitted for this CV."
      >
        <p className="text-[15px] text-[#6B7280]">
          When the coach has a stronger phrasing in mind, you&apos;ll see the
          before/after pair here.
        </p>
      </Panel>
    );
  }
  return (
    <Panel
      title="Rewrite lab"
      subtitle="Before / after pairs. Steal the phrasing on the right."
      badge={String(rewrites.length)}
    >
      <ul className="space-y-6">
        {rewrites.map((rw, i) => {
          const before = rw.evidence?.[0] ?? null;
          return (
            <li key={`${rw.section}-${i}`} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[16px] font-semibold text-[#2D3B45]">
                  {rw.title}
                </span>
                <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#9AA3AD]">
                  {rw.sectionLabel}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-[#E8EAEC] bg-[#F6F7F9] p-4">
                  <FieldLabel>You wrote</FieldLabel>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2D3B45]">
                    {before ?? "(no original captured)"}
                  </p>
                </div>
                <div className="rounded-lg border border-[#9CC5E6] bg-[#EDF5FC] p-4">
                  <FieldLabel>Try this</FieldLabel>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2D3B45]">
                    {rw.example_fix}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
