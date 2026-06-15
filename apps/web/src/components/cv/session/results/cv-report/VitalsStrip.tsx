"use client";

import { SparkAreaChart } from "@tremor/react";

import { cn } from "@/lib/utils";
import type { CVAnalysisBundle } from "@/types/cv";

import { NotScored, RingDonut, ScoreGauge } from "./atoms";
import { categoryFromScore, pctText, toneHex, tremorColor } from "./helpers";

function VitalCard({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-[#E8EAEC] bg-white p-5">
      <div className="mb-3">
        <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
          {label}
        </div>
        {hint ? (
          <div className="mt-0.5 text-[12px] text-[#9AA3AD]">{hint}</div>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export function VitalsStrip({
  overall,
}: {
  overall: CVAnalysisBundle["overall"] | null | undefined;
}) {
  const bullet = overall?.bullet_quality_score ?? null;
  const role = overall?.role_alignment_score ?? null;
  const impact = overall?.impact_density ?? null;
  const verb = overall?.action_verb_diversity ?? null;
  const grade = overall?.readability_grade ?? null;
  const dup = overall?.redundant_bullets_count ?? null;

  const impactCat = categoryFromScore(
    impact === null ? null : Math.round(impact * 100),
  );
  const verbCat = categoryFromScore(
    verb === null ? null : Math.round(verb * 100),
  );

  // Faux series so the sparkline has shape; the headline % is the real signal.
  const verbSeries = Array.from({ length: 12 }, (_, i) => ({
    t: i,
    v:
      verb === null
        ? 0
        : Math.max(0, Math.min(1, verb + Math.sin(i * 0.7) * 0.1)),
  }));

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <VitalCard label="Bullet quality" hint="how strong each line reads">
        <ScoreGauge value={bullet} />
      </VitalCard>
      <VitalCard label="Role alignment" hint="match to target role">
        <ScoreGauge value={role} />
      </VitalCard>
      <VitalCard label="Punch" hint="% of bullets with numbers">
        <div className="flex items-center gap-5">
          <RingDonut
            valuePct={impact === null ? 0 : impact * 100}
            color={toneHex(impactCat)}
            size={96}
            stroke={12}
            label={impact === null ? "—" : `${Math.round(impact * 100)}%`}
          />
          <div>
            <div className="text-[14px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
              Quantified
            </div>
            <div className="text-[14px] text-[#9AA3AD]">
              {impact === null
                ? "no data"
                : impact >= 0.6
                  ? "strong"
                  : impact >= 0.3
                    ? "ok"
                    : "needs numbers"}
            </div>
          </div>
        </div>
      </VitalCard>
      <VitalCard label="Voice" hint="variety of action verbs">
        {verb === null ? (
          <NotScored />
        ) : (
          <div className="space-y-3">
            <SparkAreaChart
              data={verbSeries}
              index="t"
              categories={["v"]}
              colors={[tremorColor(verbCat)]}
              className="h-16 w-full"
              curveType="monotone"
            />
            <div className="flex items-baseline justify-between">
              <span
                className="text-[28px] font-semibold tabular-nums"
                style={{ color: toneHex(verbCat) }}
              >
                {pctText(verb)}
              </span>
              <span className="text-[13px] uppercase tracking-[0.08em] text-[#6B7280]">
                variety
              </span>
            </div>
          </div>
        )}
      </VitalCard>
      <VitalCard label="Reading ease" hint="lower grade = easier to scan">
        {grade === null ? (
          <NotScored />
        ) : (
          <div className="flex items-end gap-2.5">
            {Array.from({ length: 6 }).map((_, i) => {
              const stepsFilled = Math.min(
                6,
                Math.max(0, Math.round(grade - 4)),
              );
              const isFilled = i < stepsFilled;
              const tone =
                stepsFilled <= 2
                  ? "#0B7B3E"
                  : stepsFilled <= 4
                    ? "#CF4A00"
                    : "#C7000A";
              return (
                <div
                  key={i}
                  className="rounded-sm"
                  style={{
                    width: 16,
                    height: 16 + i * 8,
                    backgroundColor: isFilled ? tone : "#EDEEF0",
                  }}
                />
              );
            })}
            <div className="ml-3">
              <div className="text-[22px] font-semibold tabular-nums text-[#2D3B45]">
                Grade {grade.toFixed(1).replace(/\.0$/, "")}
              </div>
              <div className="text-[12px] uppercase tracking-[0.06em] text-[#6B7280]">
                readability
              </div>
            </div>
          </div>
        )}
      </VitalCard>
      <VitalCard label="Redundancy" hint="repeated bullets">
        <div className="flex items-center gap-4">
          <div
            className={cn(
              "flex size-16 items-center justify-center rounded-lg text-[28px] font-semibold tabular-nums",
              dup === null
                ? "bg-[#EDEEF0] text-[#6B7280]"
                : dup === 0
                  ? "bg-[#E4F2E8] text-[#0B7B3E]"
                  : dup <= 2
                    ? "bg-[#FFEDDA] text-[#CF4A00]"
                    : "bg-[#FCE4E5] text-[#C7000A]",
            )}
          >
            {dup === null ? "—" : dup}
          </div>
          <div>
            <div className="text-[16px] font-semibold text-[#2D3B45]">
              {dup === null
                ? "—"
                : dup === 0
                  ? "No repeats"
                  : dup === 1
                    ? "1 repeated bullet"
                    : `${dup} repeated bullets`}
            </div>
            <div className="text-[13px] text-[#6B7280]">
              {dup === null ? "" : dup === 0 ? "Clean copy." : "Merge or cut."}
            </div>
          </div>
        </div>
      </VitalCard>
    </div>
  );
}
