"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import {
  Button,
  Flex,
  Heading,
  Pill,
  Text,
  View,
} from "@instructure/ui";

import { ResultsShell } from "@/components/results/ResultsShell";
import { cn } from "@/lib/utils";
import { type CVAnalysisBundle, type PartialCVAnalysisResponse } from "@/types/cv";

const SECTION_LABELS: Record<string, string> = {
  contact: "Contact",
  summary: "Summary",
  experience: "Experience",
  education: "Education",
  skills: "Skills",
  projects: "Projects",
  certifications: "Certifications",
  achievements: "Achievements",
  languages: "Languages",
  publications: "Publications",
  volunteer: "Volunteer",
  references: "References",
};

const SECTION_ORDER: Array<keyof CVAnalysisBundle> = [
  "contact",
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "achievements",
  "languages",
  "publications",
  "volunteer",
  "references",
];

const STAGE_LABEL: Record<string, string> = {
  initializing: "Booting up",
  extracting_pdf: "Reading your PDF",
  extracting_sections: "Pulling out sections",
  analyzing_sections: "Scoring each section",
  aggregating_results: "Stitching the scorecard",
  completed: "Done",
  error: "Hit a snag",
};

const STAGE_EMOJI: Record<string, string> = {
  initializing: "⚙️",
  extracting_pdf: "📄",
  extracting_sections: "✂️",
  analyzing_sections: "🔬",
  aggregating_results: "🧵",
  completed: "✅",
  error: "⚠️",
};

interface CVProcessingShellProps {
  fileName?: string | null;
  data: PartialCVAnalysisResponse & {
    progress?: {
      stage?: string;
      progress?: number;
      message?: string;
      completed_sections?: string[];
      failed_sections?: string[];
      total_sections?: number;
      completed_count?: number;
    };
    analysis?: CVAnalysisBundle;
  };
}

function sectionScoreOf(
  bundle: CVAnalysisBundle | undefined,
  key: keyof CVAnalysisBundle,
): number | null {
  const section = bundle?.[key] as
    | {
        clarity_score?: number | null;
        role_target_alignment?: number | null;
        specificity_score?: number | null;
      }
    | null;
  if (!section) return null;
  const candidates = [
    section.clarity_score,
    section.role_target_alignment,
    section.specificity_score,
  ];
  const score = candidates.find((s): s is number => typeof s === "number");
  return typeof score === "number" ? Math.round(score * 100) : null;
}

function categoryFromScore(
  score: number | null,
): "strong" | "watch" | "focus" | "none" {
  if (score === null) return "none";
  if (score >= 70) return "strong";
  if (score >= 45) return "watch";
  return "focus";
}

/**
 * In-flight CV analysis page. Mirrors the chrome of the final results page
 * (`ClientResultsViewer.tsx`) but fills it in gradually as Inngest Realtime
 * events land in `useCVAnalysis`. Every panel lives in its final position so
 * the page doesn't reflow on completion.
 */
export function CVProcessingShell({ fileName, data }: CVProcessingShellProps) {
  const progress = data.progress;
  const bundle = data.analysis;
  const overall = bundle?.overall ?? null;
  const stage = progress?.stage ?? "initializing";
  const pct = Math.max(
    2,
    Math.min(100, Math.round(progress?.progress ?? 0)),
  );
  const totalSections = progress?.total_sections ?? SECTION_ORDER.length;
  const completedSet = new Set(progress?.completed_sections ?? []);
  const failedSet = new Set(progress?.failed_sections ?? []);
  const completedCount =
    progress?.completed_count ?? completedSet.size;

  // Animated dot for the live indicator
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => (t + 1) % 3), 400);
    return () => clearInterval(id);
  }, []);

  const sectionRows = SECTION_ORDER.map((key) => {
    const label = SECTION_LABELS[key] ?? key;
    const score = sectionScoreOf(bundle, key);
    const isComplete = completedSet.has(key as string) || score !== null;
    const isFailed = failedSet.has(key as string);
    return { key, label, score, isComplete, isFailed };
  });

  const punch = overall?.impact_density ?? null;
  const voice = overall?.action_verb_diversity ?? null;
  const quant = overall?.quantified_bullets_ratio ?? null;
  const readability = overall?.readability_grade ?? null;

  return (
    <ResultsShell>
      {/* Top bar: back link + meta */}
      <Flex
        justifyItems="space-between"
        alignItems="center"
        gap="medium"
        wrap="wrap"
      >
        <Flex.Item>
          <Link
            href="/cv/overview"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6B7280] transition-colors hover:text-[#2D3B45]"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Back to overview
          </Link>
        </Flex.Item>
        <Flex.Item>
          <Text size="small" color="secondary">
            {fileName ? `${fileName} · ` : ""}
            Live analysis
          </Text>
        </Flex.Item>
      </Flex>

      {/* ─── PROCESSING HERO ─── */}
      <View
        as="section"
        background="primary"
        borderWidth="small"
        borderColor="primary"
        borderRadius="medium"
        padding="x-large"
        textAlign="center"
      >
        <Flex direction="column" alignItems="center" gap="medium">
          <Flex.Item>
            <span className="text-[44px]" aria-hidden>
              {STAGE_EMOJI[stage] ?? "🔄"}
            </span>
          </Flex.Item>
          <Flex.Item>
            <Heading variant="titlePageDesktop" level="h1">
              Processing data
              <span className="ml-1 tabular-nums text-[#6B7280]">
                {".".repeat(tick + 1)}
              </span>
            </Heading>
          </Flex.Item>
          <Flex.Item>
            <Text size="medium" color="secondary">
              {progress?.message ??
                STAGE_LABEL[stage] ??
                "Connecting to the analysis stream…"}
            </Text>
          </Flex.Item>
          <Flex.Item>
            <div className="w-full max-w-[420px]">
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#E8EAEC]">
                <div
                  className="h-full rounded-full bg-[#0056D2] transition-[width] duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <View as="div" margin="xx-small 0 0 0">
                <Flex justifyItems="space-between" alignItems="center" gap="small">
                  <Flex.Item>
                    <Text size="small" color="secondary">
                      {STAGE_LABEL[stage] ?? stage}
                    </Text>
                  </Flex.Item>
                  <Flex.Item>
                    <Text size="small" color="secondary">
                      {pct}%
                    </Text>
                  </Flex.Item>
                </Flex>
              </View>
            </div>
          </Flex.Item>
          {totalSections > 0 ? (
            <Flex.Item>
              <Pill color="primary">
                {completedCount}/{totalSections} sections scored
              </Pill>
            </Flex.Item>
          ) : null}
        </Flex>
      </View>

      {/* ─── SECTION SPINE ─── live fill */}
      <View
        as="section"
        background="primary"
        borderWidth="small"
        borderColor="primary"
        borderRadius="medium"
        padding="medium"
      >
        <Text
          size="x-small"
          weight="weightImportant"
          color="secondary"
          transform="uppercase"
        >
          Section spine
        </Text>
        <View as="div" margin="x-small 0 0 0">
          <div className="flex flex-wrap items-center gap-2">
            {sectionRows.map((s) => {
              const cat = categoryFromScore(s.score);
              const tone =
                s.isFailed
                  ? "#6B7280"
                  : cat === "strong"
                    ? "#0B7B3E"
                    : cat === "watch"
                      ? "#CF4A00"
                      : cat === "focus"
                        ? "#C7000A"
                        : "#C7CDD1";
              const isPending = !s.isComplete && !s.isFailed;
              return (
                <span
                  key={s.key as string}
                  title={
                    s.isFailed
                      ? `${s.label} — failed`
                      : s.isComplete
                        ? `${s.label}${s.score !== null ? ` — ${s.score}/100` : " — done"}`
                        : `${s.label} — pending`
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    isPending
                      ? "border-dashed border-[#C7CDD1] bg-transparent text-[#6B7780]"
                      : "border-[#E8EAEC] bg-white text-[#2D3B45]",
                  )}
                >
                  <span
                    className={cn(
                      "inline-block size-2 rounded-full",
                      isPending && "animate-pulse",
                    )}
                    style={{ backgroundColor: tone }}
                    aria-hidden
                  />
                  {s.label}
                  {s.score !== null ? (
                    <span className="tabular-nums text-[10px] text-[#6B7280]">
                      {s.score}
                    </span>
                  ) : null}
                </span>
              );
            })}
          </div>
        </View>
      </View>

      {/* ─── 4 STAT CHIP placeholders that fill in ─── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <ProcessingChip
          label="Punch"
          value={punch === null ? null : `${Math.round(punch * 100)}`}
          unit="% w/ numbers"
          ready={punch !== null}
        />
        <ProcessingChip
          label="Voice"
          value={voice === null ? null : `${Math.round(voice * 100)}`}
          unit="% verb variety"
          ready={voice !== null}
        />
        <ProcessingChip
          label="Quantified"
          value={quant === null ? null : `${Math.round(quant * 100)}`}
          unit="% of bullets"
          ready={quant !== null}
        />
        <ProcessingChip
          label="Reading ease"
          value={
            readability === null
              ? null
              : `Grade ${readability.toFixed(1).replace(/\.0$/, "")}`
          }
          unit="grade level"
          ready={readability !== null}
        />
      </div>

      {/* ─── CURRENT FOCUS callout ─── */}
      <View
        as="section"
        background="primary"
        borderWidth="medium"
        borderColor="info"
        borderRadius="medium"
        padding="medium"
      >
        <Flex alignItems="center" gap="medium">
          <Flex.Item>
            <Loader2 className="size-6 animate-spin text-[#0056D2]" aria-hidden />
          </Flex.Item>
          <Flex.Item shouldGrow shouldShrink>
            <Text
              size="x-small"
              weight="weightImportant"
              color="secondary"
              transform="uppercase"
            >
              Right now
            </Text>
            <View as="div" margin="xx-small 0 0 0">
              <Heading variant="titleCardLarge" level="h2">
                {progress?.message ?? STAGE_LABEL[stage] ?? "Working…"}
              </Heading>
            </View>
            <View as="div" margin="xxx-small 0 0 0">
              <Text size="small" color="secondary">
                Stage:{" "}
                <span className="font-semibold text-[#2D3B45]">
                  {STAGE_LABEL[stage] ?? stage}
                </span>
                {totalSections > 0
                  ? ` · ${completedCount} of ${totalSections} sections done`
                  : ""}
                {failedSet.size > 0
                  ? ` · ${failedSet.size} section${failedSet.size === 1 ? "" : "s"} failed`
                  : ""}
              </Text>
            </View>
          </Flex.Item>
        </Flex>
      </View>

      {/* ─── Footer ─── */}
      <Flex
        justifyItems="space-between"
        alignItems="center"
        gap="medium"
        wrap="wrap"
      >
        <Flex.Item shouldGrow shouldShrink>
          <Text size="small" color="secondary">
            This page updates live — you don&apos;t need to refresh. When the
            scorecard is ready we&apos;ll switch you over automatically.
          </Text>
        </Flex.Item>
        <Flex.Item>
          <Button color="secondary" href="/cv/overview">
            Back to overview
          </Button>
        </Flex.Item>
      </Flex>
    </ResultsShell>
  );
}

function ProcessingChip({
  label,
  value,
  unit,
  ready,
}: {
  label: string;
  value: string | null;
  unit?: string;
  ready: boolean;
}) {
  return (
    <View
      as="div"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="medium"
    >
      <Flex direction="column" gap="x-small">
        <Flex.Item>
          <Text
            size="x-small"
            weight="weightImportant"
            color="secondary"
            transform="uppercase"
          >
            {label}
          </Text>
        </Flex.Item>
        <Flex.Item>
          {ready ? (
            <Flex alignItems="end" gap="xx-small">
              <Flex.Item>
                <span className="text-[32px] font-semibold leading-none tracking-tight tabular-nums text-[#2D3B45]">
                  {value ?? "—"}
                </span>
              </Flex.Item>
              {unit ? (
                <Flex.Item>
                  <Text size="small" color="secondary">
                    {unit}
                  </Text>
                </Flex.Item>
              ) : null}
            </Flex>
          ) : (
            <div className="flex items-center gap-2">
              <span className="block h-7 w-16 animate-pulse rounded-md bg-[#EDEEF0]" />
              {unit ? (
                <Text size="small" color="secondary">
                  {unit}
                </Text>
              ) : null}
            </div>
          )}
        </Flex.Item>
        <Flex.Item>
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[#E8EAEC]">
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-500",
                ready ? "bg-[#0B7B3E]" : "bg-[#C7CDD1]",
              )}
              style={{ width: ready ? "100%" : "30%" }}
            />
          </div>
        </Flex.Item>
        <Flex.Item>
          <Text size="small" color="secondary">
            {ready ? "Scored" : "Waiting…"}
          </Text>
        </Flex.Item>
      </Flex>
    </View>
  );
}
