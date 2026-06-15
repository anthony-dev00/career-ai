"use client";

import { CheckCircle2 } from "lucide-react";

import { cn } from "@/lib/utils";
import type { CVAnalysisBundle } from "@/types/cv";

import { FlagChip, Panel, ScannerSweep } from "./atoms";
import { SECTION_META, SECTION_ORDER, type SectionKey } from "./types";

export function RobotTestHeatmap({
  bundle,
  flags,
}: {
  bundle: CVAnalysisBundle | undefined;
  flags: Array<{ section: SectionKey; flag: string }>;
}) {
  if (flags.length === 0) {
    return (
      <Panel
        title="Robot test"
        subtitle="The applicant-tracking robot didn't find any snags."
      >
        <div className="flex items-center gap-3 rounded-lg border border-[#A8DFB4] bg-[#E4F2E8] p-5 text-[16px] font-semibold text-[#0B7B3E]">
          <CheckCircle2 className="size-5" aria-hidden /> All clear — your CV
          passes ATS keyword screening.
        </div>
      </Panel>
    );
  }
  const counts = new Map<SectionKey, number>();
  for (const f of flags) {
    counts.set(f.section, (counts.get(f.section) ?? 0) + 1);
  }
  return (
    <Panel
      title="Robot test"
      subtitle="Sections × snags. Darker tile = more issues for ATS to choke on."
      badge={String(flags.length)}
    >
      <div className="relative grid grid-cols-2 gap-3 overflow-hidden sm:grid-cols-3 lg:grid-cols-4">
        <ScannerSweep />
        {SECTION_ORDER.map((key) => {
          const n = counts.get(key) ?? 0;
          const present = Boolean(bundle?.[key]);
          const bg = !present
            ? "bg-[#F8F9FA] text-[#9AA3AD]"
            : n === 0
              ? "bg-[#E4F2E8] text-[#0B7B3E] border-[#A8DFB4]"
              : n <= 2
                ? "bg-[#FFEDDA] text-[#7A5A18] border-[#F8D9BB]"
                : "bg-[#FCE4E5] text-[#A8323F] border-[#F4C4C7]";
          const Icon = SECTION_META[key].Icon;
          return (
            <div
              key={key}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg border border-[#E8EAEC] px-4 py-3",
                bg,
              )}
            >
              <div className="flex items-center gap-2">
                <Icon className="size-4" aria-hidden />
                <span className="text-[14px] font-semibold">
                  {SECTION_META[key].label}
                </span>
              </div>
              <span className="text-[18px] font-semibold tabular-nums">
                {!present ? "—" : n}
              </span>
            </div>
          );
        })}
      </div>
      <ul className="mt-5 space-y-2">
        {flags.map((f, i) => (
          <li
            key={i}
            className="flex items-start gap-3 rounded-lg border border-[#FDE6E8] bg-[#FCF2F3] p-4 text-[14px] leading-relaxed text-[#2D3B45]"
          >
            <FlagChip>{SECTION_META[f.section].label}</FlagChip>
            <span>{f.flag}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
