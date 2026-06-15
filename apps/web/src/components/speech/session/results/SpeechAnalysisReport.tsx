"use client";

import { type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Lightbulb,
  Mic2,
  Sparkles,
  Target,
  Timer,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { RoundScoreMeter } from "@/components/dashboard/RoundScoreMeter";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { normalizeAnalysisData } from "@/lib/speech/analysis-normalizer";
import {
  groupSpeechScorecardItems,
  type SpeechScoreGroup,
} from "@/lib/speech/dimension-taxonomy";
import { formatDuration } from "@/lib/speech/utils";
import { cn } from "@/lib/utils";
import type {
  AnalysisResult,
  FinalResult,
  Issue,
  PronunciationDrill,
  Rewrite,
  ScorecardItem,
  SlideFeedback,
  SpeechAnalysisPayload,
  Targets,
  TopMoment,
  VocabularyRecommendation,
} from "@/types/speech-analysis";

import { TranscriptSection, parseTimeRange } from "./TranscriptSection";

const DEFAULT_TARGETS: Targets = {
  pace_wpm: 150,
  filler_rate_per_min: 3,
  loudness_lufs: -18,
};

const SURFACE_CARD_CLASS =
  "rounded-2xl border border-slate-200 bg-white";
const SUBTLE_CARD_CLASS =
  "rounded-xl border border-slate-200 bg-slate-50/70";

interface SpeechAnalysisReportProps {
  analysisData: SpeechAnalysisPayload;
  className?: string;
}

interface TargetAlignmentDatum {
  metric: string;
  alignment: number | null;
  actual: string;
  target: string;
}

export function SpeechAnalysisReport({
  analysisData,
  className,
}: SpeechAnalysisReportProps) {
  const finalResult = coerceFinalResult(analysisData);
  const metrics = extractAnalysisResult(analysisData);

  const normalized = normalizeAnalysisData({
    result: {
      ...metrics,
      opensmile: metrics.opensmile_summary,
      vad: metrics.vad_segments,
    },
  });

  const averageScore = computeAverageScore(finalResult.scorecard);
  const headline = buildHeadline(averageScore);
  const topStrengths = sortScorecard(finalResult.scorecard, "desc").slice(0, 2);
  const focusAreas = sortScorecard(finalResult.scorecard, "asc").slice(0, 2);

  const durationSeconds =
    metrics.opensmile_summary?.duration_s ??
    metrics.librosa_summary?.duration_s ??
    null;
  const paceWpm =
    typeof metrics.wpm === "number"
      ? metrics.wpm
      : normalized.speakingPatterns.pace.wpm ?? null;
  const fillerRate =
    typeof metrics.fillers_llm?.rate_per_min === "number"
      ? metrics.fillers_llm.rate_per_min
      : normalized.speakingPatterns.fillers.rate ?? null;
  const fillerCount =
    typeof metrics.fillers_llm?.total_count === "number"
      ? metrics.fillers_llm.total_count
      : null;
  const loudness =
    typeof metrics.loudness?.lufs_integrated === "number"
      ? metrics.loudness.lufs_integrated
      : null;
  const targetPace =
    typeof finalResult.targets.pace_wpm === "number"
      ? finalResult.targets.pace_wpm
      : null;
  const targetFillerRate =
    typeof finalResult.targets.filler_rate_per_min === "number"
      ? finalResult.targets.filler_rate_per_min
      : null;
  const targetLoudness =
    typeof finalResult.targets.loudness_lufs === "number"
      ? finalResult.targets.loudness_lufs
      : null;

  const { summary: paceSummary, action: paceAction } = describePace({
    actual: paceWpm,
    target: targetPace,
    normalizedSummary: normalized.speakingPatterns.pace.description,
  });

  const { summary: fillerSummary, action: fillerAction } = describeFillers({
    rate: fillerRate,
    count: fillerCount,
    target: targetFillerRate,
    normalizedSummary: normalized.speakingPatterns.fillers.description,
  });

  const { summary: loudnessSummary, action: loudnessAction } = describeLoudness({
    actual: loudness,
    target: targetLoudness,
    normalizedSummary: normalized.voiceQuality.loudness.description,
    normalizedLevel: normalized.voiceQuality.loudness.level,
  });

  const clarityScore = normalized.voiceQuality.clarity.score;
  const claritySummary = describeClarity(
    clarityScore,
    normalized.voiceQuality.clarity.description,
  );

  const scoreGroups = groupSpeechScorecardItems(finalResult.scorecard);
  const targetAlignmentData = buildTargetAlignmentData({
    paceWpm,
    targetPace,
    fillerRate,
    targetFillerRate,
    loudness,
    targetLoudness,
  });

  const validAlignmentData = targetAlignmentData.filter(
    (item): item is TargetAlignmentDatum & { alignment: number } =>
      Number.isFinite(item.alignment),
  );

  return (
    <div className={cn("space-y-6", className)}>
      <Card className="overflow-hidden rounded-[20px] border-0 bg-linear-to-r from-[#1e3a8a] via-[#284bad] to-[#335dd3] shadow-sm">
        <CardContent className="p-6 md:p-8">
          <div className="flex items-start justify-between gap-6">
            <div className="space-y-4">
              <Badge className="rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs font-medium text-white">
                <Sparkles className="mr-2 h-3.5 w-3.5" />
                Speech Analysis Finalized
              </Badge>
              <div className="space-y-2">
                <h2 className="text-[32px] font-semibold leading-9.5 tracking-[-0.64px] text-white">
                  {headline}
                </h2>
                <p className="max-w-3xl text-base leading-7 text-[#cbd5e1]">
                  {finalResult.summary}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {typeof durationSeconds === "number" && durationSeconds > 0 && (
                  <StatChip
                    icon={<Clock3 className="h-3.5 w-3.5" />}
                    label="Spoken in"
                    value={formatMinutes(durationSeconds)}
                  />
                )}
                {typeof paceWpm === "number" && (
                  <StatChip
                    icon={<Timer className="h-3.5 w-3.5" />}
                    label="Pace"
                    value={`${Math.round(paceWpm)} WPM`}
                  />
                )}
                {typeof fillerCount === "number" && (
                  <StatChip
                    icon={<Lightbulb className="h-3.5 w-3.5" />}
                    label="Filler words"
                    value={`${fillerCount}`}
                  />
                )}
              </div>
            </div>
            <div className="hidden h-16 w-16 items-center justify-center rounded-2xl bg-white/10 text-white md:flex">
              <Mic2 className="h-7 w-7" />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_1fr]">
        <RoundScoreMeter
          module="speech"
          value={averageScore}
          title="Overall speech score"
          subtitle="Composite score across all delivery dimensions"
          minLabel="Needs work"
          maxLabel="Excellent"
          ctaHref=""
          ctaLabel=""
        />

        <Card className={SURFACE_CARD_CLASS}>
          <CardHeader className="pb-3">
            <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
              Session analytics
            </CardTitle>
            <CardDescription className="text-sm leading-6 text-[#475569]">
              Dimension scoring and target adherence from this completed run.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.8fr)]">
            <div className={SUBTLE_CARD_CLASS}>
              <div className="px-4 pb-2 pt-4">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64748b]">
                  Score groups
                </p>
                <p className="mt-1 text-xs leading-5 text-[#94a3b8]">
                  Similar rubric labels are grouped into focused score families.
                </p>
              </div>
              <div className="px-4 pb-4">
                {scoreGroups.length > 0 ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    {scoreGroups.map((group) => (
                      <ScoreGroupChart key={group.key} group={group} />
                    ))}
                  </div>
                ) : (
                  <p className="py-16 text-center text-sm text-[#64748b]">
                    Score details will appear after analysis data is finalized.
                  </p>
                )}
              </div>
            </div>

            <div className={SUBTLE_CARD_CLASS}>
              <div className="px-4 pb-2 pt-4">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64748b]">
                  Target alignment
                </p>
              </div>
              <div className="h-35 md:h-42.5 px-2">
                {validAlignmentData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={validAlignmentData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="metric"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: "#64748b", fontSize: 12 }}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: "#64748b", fontSize: 12 }}
                      />
                      <Tooltip
                        formatter={(value) => [`${Math.round(Number(value))}%`, "Alignment"]}
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid #e2e8f0",
                          boxShadow: "0px 10px 30px rgba(2, 6, 23, 0.10)",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="alignment"
                        stroke="#1e3a8a"
                        strokeWidth={3}
                        dot={{ fill: "#335dd3", stroke: "#ffffff", strokeWidth: 2, r: 5 }}
                        activeDot={{ fill: "#1e3a8a", r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="px-4 py-10 text-center text-sm text-[#64748b]">
                    Missing targets or metrics for alignment analysis.
                  </p>
                )}
              </div>
              <div className="space-y-2 px-4 pb-4">
                {targetAlignmentData.map((row) => (
                  <TargetSummaryRow
                    key={row.metric}
                    label={row.metric}
                    actual={row.actual}
                    target={row.target}
                    alignment={row.alignment}
                  />
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className={SURFACE_CARD_CLASS}>
        <CardHeader className="pb-4">
          <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
            Delivery snapshot
          </CardTitle>
          <CardDescription className="text-sm leading-6 text-[#475569]">
            Fast read on pacing, filler control, voice volume, and clarity with actionable guidance.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricHighlight
            label="Speaking pace"
            icon={<Timer className="h-4 w-4" />}
            actual={typeof paceWpm === "number" ? `${Math.round(paceWpm)} WPM` : null}
            target={typeof targetPace === "number" ? `${targetPace} WPM` : null}
            score={normalized.speakingPatterns.pace.score}
            insight={paceSummary}
            action={paceAction}
          />
          <MetricHighlight
            label="Filler control"
            icon={<Lightbulb className="h-4 w-4" />}
            actual={typeof fillerRate === "number" ? `${fillerRate.toFixed(1)} / min` : null}
            target={typeof targetFillerRate === "number" ? `${targetFillerRate.toFixed(1)} / min` : null}
            score={normalized.speakingPatterns.fillers.score}
            insight={fillerSummary}
            action={fillerAction}
          />
          <MetricHighlight
            label="Voice volume"
            icon={<Volume2 className="h-4 w-4" />}
            actual={voiceVolumeLabel(loudness, targetLoudness)}
            target="Balanced range"
            score={normalized.voiceQuality.loudness.score}
            insight={loudnessSummary}
            action={loudnessAction}
          />
          <MetricHighlight
            label="Clarity"
            icon={<Wand2 className="h-4 w-4" />}
            actual={`${Math.round(clarityScore)} / 100`}
            score={clarityScore}
            insight={claritySummary.summary}
            action={claritySummary.action}
          />
        </CardContent>
      </Card>

      {typeof finalResult.slide_coverage_score === "number" && (
        <SlideCoverageSection
          coverageScore={finalResult.slide_coverage_score}
          slideFeedback={finalResult.slide_feedback ?? []}
        />
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card className={SURFACE_CARD_CLASS}>
          <CardHeader className="pb-4">
            <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
              What to fix next
            </CardTitle>
            <CardDescription className="text-sm leading-6 text-[#475569]">
              Clear explanations of each issue and the drill to fix it.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {finalResult.issues.length > 0 ? (
              finalResult.issues.map((issue, index) => (
                <IssueItem key={`${issue.dimension}-${index}`} issue={issue} />
              ))
            ) : (
              <p className="text-sm text-[#64748b]">
                No issues detected. Keep rehearsing to lock in your momentum.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className={SURFACE_CARD_CLASS}>
          <CardHeader className="pb-4">
            <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
              Action plan
            </CardTitle>
            <CardDescription className="text-sm leading-6 text-[#475569]">
              Targets and drills to improve your next run quickly.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-3">
              <SectionLabel icon={<Target className="h-3.5 w-3.5" />}>Targets</SectionLabel>
              <div className="space-y-3 text-sm">
                <TargetRow
                  label="Pace"
                  actual={typeof paceWpm === "number" ? `${Math.round(paceWpm)} WPM` : "—"}
                  target={typeof targetPace === "number" ? `${targetPace} WPM` : "—"}
                  guidance={paceAction}
                />
                <TargetRow
                  label="Filler rate"
                  actual={typeof fillerRate === "number" ? `${fillerRate.toFixed(1)} / min` : "—"}
                  target={typeof targetFillerRate === "number" ? `${targetFillerRate.toFixed(1)} / min` : "—"}
                  guidance={fillerAction}
                />
                <TargetRow
                  label="Voice volume"
                  actual={voiceVolumeLabel(loudness, targetLoudness) ?? "—"}
                  target="Balanced range"
                  guidance={loudnessAction}
                />
              </div>
            </div>
            <Separator />
            <div className="space-y-3">
              <SectionLabel icon={<Lightbulb className="h-3.5 w-3.5" />}>
                Practice drills
              </SectionLabel>
              {finalResult.drills.length > 0 ? (
                <ol className="space-y-3 text-sm leading-relaxed">
                  {finalResult.drills.map((drill, index) => (
                    <li key={`${index}-${drill.slice(0, 8)}`} className="flex gap-3">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#c9cff8] bg-[#e4e7fb] text-xs font-semibold text-[#1e3a8a]">
                        {index + 1}
                      </span>
                      <span className="flex-1 text-[#475569]">{drill}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-[#64748b]">
                  We will add custom drills here once analysis captures enough data.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {(finalResult.pronunciation_drills?.length ?? 0) > 0 && (
        <Card className={SURFACE_CARD_CLASS}>
          <CardHeader className="pb-4">
            <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
              Pronunciation drills
            </CardTitle>
            <CardDescription className="text-sm leading-6 text-[#475569]">
              Targeted exercises for words where pronunciation errors were detected.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {finalResult.pronunciation_drills!.map((drill, index) => (
              <PronunciationDrillCard key={`${drill.word}-${index}`} drill={drill} />
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card className={SURFACE_CARD_CLASS}>
          <CardHeader className="pb-4">
            <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
              Language clean-up
            </CardTitle>
            <CardDescription className="text-sm leading-6 text-[#475569]">
              Replace rough phrasing with stronger alternatives.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {finalResult.rewrites.length > 0 ? (
              finalResult.rewrites.map((rewrite, index) => (
                <RewriteItem key={`${rewrite.original}-${index}`} rewrite={rewrite} />
              ))
            ) : (
              <p className="text-sm text-[#64748b]">No rewrite suggestions for this run.</p>
            )}
          </CardContent>
        </Card>

        <Card className={SURFACE_CARD_CLASS}>
          <CardHeader className="pb-4">
            <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
              Highlights to keep
            </CardTitle>
            <CardDescription className="text-sm leading-6 text-[#475569]">
              Moments that landed well and should be reused.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {finalResult.top_moments.length > 0 ? (
              finalResult.top_moments.map((moment, index) => (
                <MomentItem key={`${moment.start}-${index}`} moment={moment} />
              ))
            ) : (
              <p className="text-sm text-[#64748b]">
                We will surface your strongest moments once they are detected.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {(finalResult.vocabulary_recommendations?.length ?? 0) > 0 && (
        <Card className={SURFACE_CARD_CLASS}>
          <CardHeader className="pb-4">
            <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
              Vocabulary upgrades
            </CardTitle>
            <CardDescription className="text-sm leading-6 text-[#475569]">
              Industry-appropriate alternatives to sharpen your diction.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {finalResult.vocabulary_recommendations!.map((rec, index) => (
              <VocabularyItem key={`${rec.original}-${index}`} rec={rec} />
            ))}
          </CardContent>
        </Card>
      )}

      <Card className={SURFACE_CARD_CLASS}>
        <CardHeader className="pb-4">
          <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
            Full scorecard
          </CardTitle>
          <CardDescription className="text-sm leading-6 text-[#475569]">
            Detailed rationale for each scored dimension.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {finalResult.scorecard.length > 0 ? (
            finalResult.scorecard.map((item) => (
              <div key={item.name} className={SUBTLE_CARD_CLASS}>
                <div className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#0f172a]">{item.name}</h3>
                    <Badge variant="outline" className="rounded-full border-[#cbd5e1] text-[#1e3a8a]">
                      {item.score}/100
                    </Badge>
                  </div>
                  <Progress value={item.score} className="h-1.5" />
                  <p className="text-sm leading-relaxed text-[#475569]">{item.rationale}</p>
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-[#64748b]">
              Score details will appear here after the analysis finishes.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className={SURFACE_CARD_CLASS}>
        <CardHeader className="pb-4">
          <CardTitle className="text-[20px] font-semibold leading-6 tracking-[-0.4px] text-[#0f172a]">
            Score highlights
          </CardTitle>
          <CardDescription className="text-sm leading-6 text-[#475569]">
            A quick scan of strongest areas and the next focus zones.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-3">
            <SectionLabel icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
              High notes
            </SectionLabel>
            {topStrengths.length > 0 ? (
              topStrengths.map((item) => (
                <ScoreTag key={item.name} item={item} tone="positive" />
              ))
            ) : (
              <p className="text-sm text-[#64748b]">No strong areas captured yet.</p>
            )}
          </div>
          <Separator />
          <div className="space-y-3">
            <SectionLabel icon={<AlertTriangle className="h-3.5 w-3.5" />}>
              Next focus
            </SectionLabel>
            {focusAreas.length > 0 ? (
              focusAreas.map((item) => (
                <ScoreTag key={item.name} item={item} tone="warning" />
              ))
            ) : (
              <p className="text-sm text-[#64748b]">No focus areas available yet.</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function coerceFinalResult(data: SpeechAnalysisPayload): FinalResult {
  const candidate = hasScorecard(data.result)
    ? data.result
    : hasScorecard(data)
      ? (data as FinalResult)
      : undefined;

  return {
    summary:
      candidate?.summary ??
      (typeof data.summary === "string" ? data.summary : undefined) ??
      "Analysis ready",
    scorecard:
      candidate?.scorecard ??
      (Array.isArray(data.scorecard) ? data.scorecard : []) ??
      [],
    issues:
      candidate?.issues ??
      (Array.isArray(data.issues) ? data.issues : []) ??
      [],
    top_moments:
      candidate?.top_moments ??
      (Array.isArray(data.top_moments) ? data.top_moments : []) ??
      [],
    rewrites:
      candidate?.rewrites ??
      (Array.isArray(data.rewrites) ? data.rewrites : []) ??
      [],
    drills:
      candidate?.drills ??
      (Array.isArray(data.drills) ? data.drills : []) ??
      [],
    targets: {
      ...DEFAULT_TARGETS,
      ...(candidate?.targets ?? {}),
      ...(data.targets ?? {}),
    },
    vocabulary_recommendations:
      candidate?.vocabulary_recommendations ??
      (Array.isArray(data.vocabulary_recommendations) ? data.vocabulary_recommendations : []),
    pronunciation_drills:
      candidate?.pronunciation_drills ??
      (Array.isArray(data.pronunciation_drills) ? data.pronunciation_drills : []),
    slide_coverage_score:
      candidate?.slide_coverage_score ??
      (typeof data.slide_coverage_score === "number" ? data.slide_coverage_score : null),
    slide_feedback:
      candidate?.slide_feedback ??
      (Array.isArray(data.slide_feedback) ? data.slide_feedback : null),
  };
}

function hasScorecard(value: unknown): value is FinalResult {
  if (!value || typeof value !== "object") {
    return false;
  }

  const record = value as { scorecard?: unknown; summary?: unknown };
  return Array.isArray(record.scorecard) && typeof record.summary === "string";
}

function extractAnalysisResult(
  data: SpeechAnalysisPayload,
): Partial<AnalysisResult> {
  const source = (data.analysisResult ?? data) as Partial<
    AnalysisResult & {
      vad?: AnalysisResult["vad_segments"];
      librosa?: AnalysisResult["librosa_summary"];
    }
  >;

  return {
    wpm: source?.wpm ?? undefined,
    loudness: source?.loudness ?? undefined,
    opensmile_summary:
      source?.opensmile_summary ?? source?.opensmile ?? undefined,
    librosa_summary: source?.librosa_summary ?? source?.librosa ?? undefined,
    vad_segments: source?.vad_segments ?? source?.vad ?? undefined,
    fillers_llm: source?.fillers_llm ?? undefined,
    filler_bursts: source?.filler_bursts ?? undefined,
    long_pauses: source?.long_pauses ?? undefined,
    parselmouth: source?.parselmouth ?? undefined,
    structure: source?.structure ?? undefined,
  };
}

function computeAverageScore(scorecard: ScorecardItem[]): number {
  if (!scorecard.length) return NaN;
  const total = scorecard.reduce((sum, item) => sum + (item.score ?? 0), 0);
  return total / scorecard.length;
}

function sortScorecard(
  scorecard: ScorecardItem[],
  direction: "asc" | "desc",
) {
  return [...scorecard].sort((a, b) => {
    return direction === "asc" ? a.score - b.score : b.score - a.score;
  });
}

function buildHeadline(averageScore: number): string {
  if (!Number.isFinite(averageScore)) {
    return "Your speech, distilled.";
  }

  if (averageScore >= 80) {
    return "You are nearly stage ready. Keep this momentum.";
  }

  if (averageScore >= 60) {
    return "Strong foundation. Let us smooth the rough edges.";
  }

  return "We mapped the friction points so you can improve quickly.";
}

function formatMinutes(durationSeconds: number): string {
  const minutes = Math.floor(durationSeconds / 60);
  const seconds = Math.round(durationSeconds % 60);
  if (minutes <= 0) {
    return `${seconds}s`;
  }
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function buildTargetAlignmentData({
  paceWpm,
  targetPace,
  fillerRate,
  targetFillerRate,
  loudness,
  targetLoudness,
}: {
  paceWpm: number | null;
  targetPace: number | null;
  fillerRate: number | null;
  targetFillerRate: number | null;
  loudness: number | null;
  targetLoudness: number | null;
}): TargetAlignmentDatum[] {
  return [
    {
      metric: "Pace",
      alignment: computePaceAlignment(paceWpm, targetPace),
      actual: paceWpm != null ? `${Math.round(paceWpm)} WPM` : "—",
      target: targetPace != null ? `${targetPace} WPM` : "—",
    },
    {
      metric: "Fillers",
      alignment: computeFillerAlignment(fillerRate, targetFillerRate),
      actual: fillerRate != null ? `${fillerRate.toFixed(1)} / min` : "—",
      target: targetFillerRate != null ? `${targetFillerRate.toFixed(1)} / min` : "—",
    },
    {
      metric: "Voice volume",
      alignment: computeLoudnessAlignment(loudness, targetLoudness),
      actual: voiceVolumeLabel(loudness, targetLoudness) ?? "—",
      target: "Balanced range",
    },
  ];
}

function voiceVolumeLabel(actual: number | null, target: number | null): string | null {
  if (actual == null) return null;
  if (target == null) return "Measured";
  const delta = actual - target;
  if (Math.abs(delta) <= 2) return "Balanced";
  return delta > 0 ? "Too loud" : "Too soft";
}

function computePaceAlignment(actual: number | null, target: number | null) {
  if (actual == null || target == null || target === 0) return null;
  const percentDiff = (Math.abs(actual - target) / Math.abs(target)) * 100;
  return clampScore(100 - percentDiff);
}

function computeFillerAlignment(actual: number | null, target: number | null) {
  if (actual == null || target == null || target <= 0) return null;
  if (actual <= target) return 100;
  return clampScore((target / actual) * 100);
}

function computeLoudnessAlignment(actual: number | null, target: number | null) {
  if (actual == null || target == null) return null;
  const diff = Math.abs(actual - target);
  return clampScore(100 - diff * 12.5);
}

interface StatChipProps {
  icon: ReactNode;
  label: string;
  value: string;
}

function StatChip({ icon, label, value }: StatChipProps) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-[#e2e8f0]">
      {icon}
      <span className="text-white">{value}</span>
      <span>{label}</span>
    </div>
  );
}

interface TargetSummaryRowProps {
  label: string;
  actual: string;
  target: string;
  alignment: number | null;
}

function TargetSummaryRow({ label, actual, target, alignment }: TargetSummaryRowProps) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs">
      <div className="space-y-0.5">
        <p className="font-semibold text-[#0f172a]">{label}</p>
        <p className="text-[#64748b]">
          {actual} · goal {target}
        </p>
      </div>
      <Badge variant="outline" className="rounded-full border-[#c9cff8] text-[#1e3a8a]">
        {alignment == null ? "—" : `${Math.round(alignment)}%`}
      </Badge>
    </div>
  );
}

function ScoreGroupChart({ group }: { group: SpeechScoreGroup }) {
  const angledTicks =
    group.items.length > 2 || group.items.some((item) => item.name.length > 14);

  return (
    <div className="rounded-xl border border-[#e2e8f0] bg-white p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[#0f172a]">{group.label}</p>
          <p className="mt-1 text-xs leading-5 text-[#64748b]">{group.description}</p>
        </div>
        <Badge variant="outline" className="rounded-full border-[#cbd5e1] text-[#1e3a8a]">
          {group.average}/100
        </Badge>
      </div>
      <div className="mt-3 h-[140px] md:h-[180px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={group.items}
            margin={{ top: 8, right: 8, left: 0, bottom: angledTicks ? 26 : 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="name"
              tickLine={false}
              axisLine={false}
              interval={0}
              angle={angledTicks ? -18 : 0}
              textAnchor={angledTicks ? "end" : "middle"}
              height={angledTicks ? 48 : undefined}
              tick={{ fill: "#64748b", fontSize: 11 }}
            />
            <YAxis
              domain={[0, 100]}
              tickLine={false}
              axisLine={false}
              width={30}
              tick={{ fill: "#64748b", fontSize: 11 }}
            />
            <Tooltip
              cursor={{ fill: "rgba(51,93,211,0.08)" }}
              formatter={(value) => [`${Math.round(Number(value))} / 100`, "Score"]}
              contentStyle={{
                borderRadius: 12,
                border: "1px solid #e2e8f0",
                boxShadow: "0px 10px 30px rgba(2, 6, 23, 0.10)",
              }}
            />
            <Bar
              dataKey="score"
              fill={scoreGroupColor(group.key)}
              radius={[4, 4, 0, 0]}
              maxBarSize={34}
              minPointSize={2}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function scoreGroupColor(key: SpeechScoreGroup["key"]) {
  switch (key) {
    case "delivery":
      return "#0f766e";
    case "language":
      return "#2563eb";
    case "structure":
      return "#7c3aed";
    case "presence":
      return "#f59e0b";
    case "environment":
      return "#64748b";
    default:
      return "#94a3b8";
  }
}

interface MetricHighlightProps {
  label: string;
  icon: ReactNode;
  actual: string | null;
  target?: string | null;
  score: number;
  insight: string;
  action: string;
}

function MetricHighlight({
  label,
  icon,
  actual,
  target,
  score,
  insight,
  action,
}: MetricHighlightProps) {
  const hasScore = Number.isFinite(score);
  const safeScore = hasScore ? clampScore(score) : 0;

  return (
    <div className={cn(SUBTLE_CARD_CLASS, "flex h-full flex-col justify-between p-4")}>
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0f172a]">
          {icon}
          {label}
        </div>
        <div className="space-y-1">
          <p className="text-4xl font-semibold leading-tight tracking-[-0.02em] text-[#0f172a]">
            {actual ?? "—"}
          </p>
          {target ? (
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64748b]">
              Goal · {target}
            </p>
          ) : null}
        </div>
        <p className="text-sm leading-6 text-[#475569]">{insight}</p>
      </div>
      <div className="space-y-2 pt-4">
        <Progress value={safeScore} className="h-2" />
        <p className="text-xs text-[#64748b]">
          {hasScore ? `${Math.round(safeScore)} / 100` : "Score pending"}
        </p>
        <p className="text-sm font-medium text-[#0f172a]">{action}</p>
      </div>
    </div>
  );
}

interface SectionLabelProps {
  icon: ReactNode;
  children: ReactNode;
}

function SectionLabel({ icon, children }: SectionLabelProps) {
  return (
    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#64748b]">
      {icon}
      {children}
    </div>
  );
}

interface ScoreTagProps {
  item: ScorecardItem;
  tone: "positive" | "warning";
}

function ScoreTag({ item, tone }: ScoreTagProps) {
  return (
    <div className={cn(SUBTLE_CARD_CLASS, "flex items-start justify-between gap-3 p-4")}>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[#0f172a]">{item.name}</p>
        <p className="text-sm leading-relaxed text-[#475569]">{item.rationale}</p>
      </div>
      <Badge
        variant="outline"
        className={cn(
          "mt-1 rounded-full",
          tone === "positive"
            ? "border-[#22c55e] text-[#15803d]"
            : "border-[#fbbf24] text-[#92400e]",
        )}
      >
        {item.score}
      </Badge>
    </div>
  );
}

interface TargetRowProps {
  label: string;
  actual: string;
  target: string;
  guidance: string;
}

function TargetRow({ label, actual, target, guidance }: TargetRowProps) {
  return (
    <div className={cn(SUBTLE_CARD_CLASS, "space-y-2 p-4")}>
      <div className="flex items-center justify-between text-sm font-semibold text-[#0f172a]">
        <span>{label}</span>
        <span>{actual}</span>
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64748b]">
        Target · {target}
      </p>
      <p className="text-sm leading-relaxed text-[#475569]">{guidance}</p>
    </div>
  );
}

interface IssueItemProps {
  issue: Issue;
}

function IssueItem({ issue }: IssueItemProps) {
  const friendlyDimension = friendlyDimensionName(issue.dimension);
  const ranges = parseTimeRange(issue.when ?? "");

  return (
    <div className={cn(SUBTLE_CARD_CLASS, "space-y-4 p-4")}>
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#0f172a]">{friendlyDimension}</p>
          <p className="text-sm text-[#475569]">{issue.what_happened}</p>
        </div>
        <Badge variant="outline" className={cn("rounded-full uppercase", severityBadgeClass(issue.severity))}>
          {issue.severity}
        </Badge>
      </div>
      <div className="space-y-1 text-sm text-[#475569]">
        <p>
          <span className="font-semibold text-[#0f172a]">Why it matters:</span>{" "}
          {issue.why_it_matters}
        </p>
        <p>
          <span className="font-semibold text-[#0f172a]">Fix it by:</span>{" "}
          {issue.how_to_fix}
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-[#335dd3] bg-[#f2f3fd] px-3 py-2 text-sm text-[#1e3a8a]">
        {issue.drill}
      </div>
      {ranges.length > 0 ? (
        <div className="space-y-2">
          {ranges.map((range, index) => (
            <TranscriptSection
              key={`${range.start}-${index}`}
              start={range.start}
              end={range.end}
              label="Playback focus"
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

interface RewriteItemProps {
  rewrite: Rewrite;
}

function RewriteItem({ rewrite }: RewriteItemProps) {
  return (
    <div className={cn(SUBTLE_CARD_CLASS, "space-y-3 p-4")}>
      <TranscriptSection start={rewrite.start} end={rewrite.end} label="Rewrite focus" />
      <div className="space-y-2 text-sm">
        <p className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3 text-[#b91c1c]">
          <span className="font-semibold">Original:</span> {rewrite.original}
        </p>
        <p className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-3 text-[#166534]">
          <span className="font-semibold">Try:</span> {rewrite.improved}
        </p>
      </div>
    </div>
  );
}

interface MomentItemProps {
  moment: TopMoment;
}

function MomentItem({ moment }: MomentItemProps) {
  return (
    <div className={cn(SUBTLE_CARD_CLASS, "p-4")}>
      <p className="text-xs text-[#64748b]">
        {formatDuration(moment.start)} - {formatDuration(moment.end)}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[#0f172a]">{moment.note}</p>
    </div>
  );
}

interface VocabularyItemProps {
  rec: VocabularyRecommendation;
}

function VocabularyItem({ rec }: VocabularyItemProps) {
  return (
    <div className={cn(SUBTLE_CARD_CLASS, "space-y-2 p-4")}>
      <p className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c] line-through">
        {rec.original}
      </p>
      <p className="rounded-lg border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-2 text-sm font-medium text-[#166534]">
        {rec.suggested}
      </p>
      <p className="text-xs leading-relaxed text-[#64748b]">{rec.reason}</p>
    </div>
  );
}

function PronunciationDrillCard({ drill }: { drill: PronunciationDrill }) {
  return (
    <div className={cn(SUBTLE_CARD_CLASS, "space-y-3 p-4")}>
      <div className="flex items-center gap-3">
        <span className="rounded-md border border-[#fed7aa] bg-[#fff7ed] px-2.5 py-1 text-sm font-semibold text-[#c2410c]">
          {drill.word}
        </span>
        <span className="font-mono text-sm text-[#64748b]">{drill.ipa}</span>
      </div>
      {drill.practice_phrases.length > 0 && (
        <ul className="space-y-1 text-sm text-[#475569]">
          {drill.practice_phrases.map((phrase, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-0.5 text-[#94a3b8]">•</span>
              <span>{phrase}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-relaxed text-[#64748b]">{drill.tip}</p>
    </div>
  );
}

function friendlyDimensionName(dimension: string): string {
  switch (dimension.toLowerCase()) {
    case "clarity":
      return "Make the message clear";
    case "pace":
      return "Calm the speed";
    case "structure":
      return "Give it structure";
    case "impact":
      return "Sharpen the impact";
    default:
      return dimension;
  }
}

function severityBadgeClass(severity: Issue["severity"]): string {
  switch (severity) {
    case "high":
      return "border-[#ef4444] text-[#b91c1c]";
    case "medium":
      return "border-[#fbbf24] text-[#92400e]";
    case "low":
      return "border-[#94a3b8] text-[#475569]";
    default:
      return "border-[#94a3b8] text-[#475569]";
  }
}

function describePace({
  actual,
  target,
  normalizedSummary,
}: {
  actual: number | null;
  target: number | null;
  normalizedSummary: string;
}): { summary: string; action: string } {
  if (actual == null) {
    return {
      summary: "We could not capture your speed this time.",
      action: "Record again to measure your pace and fine-tune delivery.",
    };
  }

  const rounded = Math.round(actual);

  if (!target) {
    return {
      summary: `You are speaking at roughly ${rounded} words per minute. ${normalizedSummary}`,
      action: "Keep the pace intentional and add a short breath before key ideas.",
    };
  }

  const delta = rounded - target;
  if (Math.abs(delta) <= 5) {
    return {
      summary: `Right on tempo at about ${rounded} words per minute (goal ${target}).`,
      action: "Maintain this rhythm and use pauses to spotlight key points.",
    };
  }

  if (delta > 0) {
    const advice =
      delta > 25
        ? "Slow each sentence slightly and pause between ideas so listeners can keep up."
        : "Insert a half-second pause after each sentence to let the point land.";
    return {
      summary: `Fast at about ${rounded} words per minute (goal ${target}).`,
      action: advice,
    };
  }

  const advice =
    delta < -20
      ? "Pick up your energy with shorter sentences and more vocal intent."
      : "Add a touch more energy so the message feels alive.";
  return {
    summary: `On the slower side at about ${rounded} words per minute (goal ${target}).`,
    action: advice,
  };
}

function describeFillers({
  rate,
  count,
  target,
  normalizedSummary,
}: {
  rate: number | null;
  count: number | null;
  target: number | null;
  normalizedSummary: string;
}): { summary: string; action: string } {
  if (rate == null) {
    return {
      summary: "We could not measure filler words during this run.",
      action: "Try another rehearsal to surface filler patterns.",
    };
  }

  const roundedRate = Number(rate.toFixed(1));
  if (target == null) {
    return {
      summary: `You used about ${roundedRate} filler words per minute. ${normalizedSummary}`,
      action: "Swap filler words for a one-beat pause to sound more intentional.",
    };
  }

  const delta = roundedRate - target;
  if (delta <= 0) {
    return {
      summary: `Great control: ${roundedRate} fillers per minute (goal ${target}).`,
      action: "Keep leaning on short breath pauses when you need to think.",
    };
  }

  const advice =
    delta > 2
      ? "Practice responding with a silent breath instead of a filler phrase."
      : "When a filler is coming, pause for a beat and restart the sentence.";
  const totalPart = count ? ` (${count} total)` : "";
  return {
    summary: `Frequent fillers at ${roundedRate} per minute${totalPart} (goal ${target}).`,
    action: advice,
  };
}

function describeLoudness({
  actual,
  target,
  normalizedSummary,
  normalizedLevel,
}: {
  actual: number | null;
  target: number | null;
  normalizedSummary: string;
  normalizedLevel?: string;
}): { summary: string; action: string } {
  if (actual == null) {
    if (normalizedLevel) {
      return {
        summary: `${friendlyLoudnessLevel(normalizedLevel)}. ${normalizedSummary}`,
        action: "Hold steady at that mic distance for consistent loudness.",
      };
    }
    return {
      summary: "Microphone level was not captured.",
      action: "Record again and stay a consistent distance from the mic.",
    };
  }

  if (target == null) {
    return {
      summary: `Voice volume is measured and being tracked. (LUFS means Loudness Units relative to Full Scale.) ${normalizedSummary}`,
      action: "Keep your tone steady and let the mic do the heavy lifting.",
    };
  }

  const delta = actual - target;
  if (Math.abs(delta) <= 2) {
    return {
      summary: "Voice volume is in a balanced range.",
      action: "Stay relaxed. This is the sweet spot for clarity and presence.",
    };
  }

  if (delta > 0) {
    return {
      summary: "Voice volume is running too loud.",
      action: "Soften projection slightly and ease breath pressure.",
    };
  }

  return {
    summary: "Voice volume is a bit too soft.",
    action: "Lean closer to the mic and support your voice with a deeper breath.",
  };
}

function friendlyLoudnessLevel(level: string) {
  switch (level) {
    case "very_quiet":
      return "Voice came through very quietly";
    case "quiet":
      return "Voice landed a bit on the quiet side";
    case "good":
      return "Voice level was comfortably balanced";
    case "loud":
      return "Voice ran on the louder side";
    case "very_loud":
      return "Voice peaked very hot";
    default:
      return "Mic level registered";
  }
}

function describeClarity(score: number, description: string): {
  summary: string;
  action: string;
} {
  if (!Number.isFinite(score)) {
    return {
      summary: "Clarity score pending.",
      action: "We will surface clarity guidance once available.",
    };
  }

  if (score >= 80) {
    return {
      summary: `Sharp and clear (${Math.round(score)}/100).`,
      action: description,
    };
  }

  if (score >= 60) {
    return {
      summary: `Mostly clear (${Math.round(score)}/100) with room to refine articulation.`,
      action: description,
    };
  }

  return {
    summary: `Clarity needs polish (${Math.round(score)}/100).`,
    action: "Practice slowing down tricky phrases and emphasizing key consonants.",
  };
}

// ---------------------------------------------------------------------------
// Slide Coverage Section
// ---------------------------------------------------------------------------

function slideCoverageLabel(score: number): string {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Good";
  if (score >= 50) return "Needs work";
  return "Low coverage";
}

function slideCoverageColor(score: number): string {
  if (score >= 85) return "text-emerald-700 bg-emerald-50 border-emerald-200";
  if (score >= 70) return "text-blue-700 bg-blue-50 border-blue-200";
  if (score >= 50) return "text-amber-700 bg-amber-50 border-amber-200";
  return "text-red-700 bg-red-50 border-red-200";
}

function SlideCoverageSection({
  coverageScore,
  slideFeedback,
}: {
  coverageScore: number;
  slideFeedback: SlideFeedback[];
}) {
  const label = slideCoverageLabel(coverageScore);
  const colorClass = slideCoverageColor(coverageScore);

  return (
    <Card className={SURFACE_CARD_CLASS}>
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <CardTitle className="text-[24px] font-semibold leading-7.25 tracking-[-0.48px] text-[#0f172a]">
              Slide coverage
            </CardTitle>
            <CardDescription className="text-sm leading-6 text-[#475569]">
              How well your delivery matched each slide&apos;s key content and pacing.
            </CardDescription>
          </div>
          <div
            className={`shrink-0 rounded-xl border px-4 py-2 text-center ${colorClass}`}
          >
            <p className="text-[22px] font-bold leading-none">{Math.round(coverageScore)}</p>
            <p className="mt-0.5 text-[11px] font-medium">{label}</p>
          </div>
        </div>
      </CardHeader>
      {slideFeedback.length > 0 && (
        <CardContent>
          <div className="space-y-3">
            {slideFeedback.map((sf) => (
              <div
                key={sf.slide_number}
                className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3"
              >
                <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#64748b]">
                  Slide {sf.slide_number}
                </p>
                <div className="grid gap-2 md:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-medium text-[#94a3b8]">Coverage</p>
                    <p className="text-[13px] leading-5 text-[#334155]">{sf.coverage_note}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#94a3b8]">Pacing</p>
                    <p className="text-[13px] leading-5 text-[#334155]">{sf.pacing_note}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

export default SpeechAnalysisReport;
