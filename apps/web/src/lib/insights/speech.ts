/**
 * Speech insights — client-side translation layer.
 *
 * Takes the raw SpeechAnalysisPayload from the analysis worker and produces
 * a student-friendly view-model where every numerical field has been turned
 * into (category, plain-language label, optional verb-sentence advice).
 *
 * NO LLM calls. NO server changes. Pure deterministic transformation +
 * curated copy. Built for grade 6-12 audience.
 */

import type {
  AnalysisResult,
  FinalResult,
  Issue,
  Rewrite,
  ScorecardItem,
  SpeechAnalysisPayload,
  TopMoment,
} from "@/types/speech-analysis";
import {
  bandToCategory,
  categorizeBand,
  categorizeCeiling,
  categorize,
  type Category,
  type BandCategory,
} from "./shared/categorize";
import {
  CLIPPING_RATIO,
  FILLER_RATE_PER_MIN,
  LOUDNESS_LUFS,
  PACE_WPM,
  PITCH_RANGE_SEMITONES,
  VOICED_RATIO,
} from "./shared/targets";

/* ─── Public types ─────────────────────────────────────────────────── */

export interface SpeechHeadline {
  score: number | null;
  emoji: string;
  verdict: string;
  helper: string;
  deltaVsAvg: number | null;
  /** True when this run's score is the user's best so far (across all completed runs). */
  isPersonalBest: boolean;
  /** Punchy, kid-voiced one-liner reaction ("Sweet take!", "Nice jump!", "Big win on pace!"). */
  reaction: string;
}

export interface MomentumStats {
  /** Distinct calendar days in the last 7 days with at least one analysed run (including this one). */
  streakDays: number;
  /** Count of runs completed in the last 7 days (including this one). */
  runsThisWeek: number;
  /** Total runs on file for this user (including this one). */
  totalRuns: number;
}

export interface WaveformPoint {
  /** seconds from start */
  at: number;
  /** 0–1 normalised intensity */
  intensity: number;
}

export interface PaceInsight {
  wpm: number | null;
  target: { min: number; max: number };
  category: Category;
  bandCategory: BandCategory;
  /** Plain-language one-liner — e.g. "Comfy pace". */
  label: string;
  /** Optional one-verb advice if not in band — e.g. "Try slowing down a little next time." Null if comfortable. */
  advice: string | null;
}

export interface FillersInsight {
  count: number | null;
  ratePerMin: number | null;
  target: number;
  category: Category;
  label: string;
  advice: string | null;
  /** Each occurrence on the audio timeline (start = seconds from start). */
  moments: Array<{ start: number; end: number; word: string; confidence: number }>;
  /** Clusters of fillers in short windows. */
  bursts: Array<{ start: number; end: number; count: number }>;
}

export interface VoiceInsight {
  pitchVariety: Category;
  pitchLabel: string;
  pitchAdvice: string | null;
  loudness: Category;
  loudnessLabel: string;
  loudnessAdvice: string | null;
  micQuality: Category;
  micLabel: string;
  micAdvice: string | null;
  voicedRatio: Category;
  voicedLabel: string;
}

export interface PausesInsight {
  count: number;
  total: number;
  /** Each long pause with start/end/duration. */
  moments: Array<{ at: number; duration: number }>;
  label: string;
}

export interface StructureInsight {
  opening: string | null;
  body: string | null;
  ending: string | null;
  fillerCommentary: string | null;
  /** Transition points within your take. */
  transitions: Array<{ at: number; note: string }>;
}

export type TimelineEventKind =
  | "filler"
  | "long-pause"
  | "issue"
  | "highlight"
  | "transition";

export interface TimelineEvent {
  kind: TimelineEventKind;
  at: number;
  /** Severity tier — null if not applicable. */
  severity: "high" | "medium" | "low" | null;
  /** Short label rendered on the dot/marker. */
  label: string;
  /** Longer explanation shown on hover / expand. */
  detail: string | null;
  /** Optional secondary timestamp (e.g. end of rewrite span). */
  to?: number;
}

export interface ScoreDimensionInsight {
  name: string;
  score: number;
  category: Category;
  label: string;
  /** The model's rationale, preserved verbatim. We don't rewrite AI text. */
  rationale: string;
}

export interface RewriteInsight {
  at: number;
  to: number;
  original: string;
  improved: string;
}

export interface NextStep {
  title: string;
  detail: string;
  severity: "high" | "medium" | "low";
}

export interface SpeechInsights {
  headline: SpeechHeadline;
  /** Streak / weekly cadence / total run count — drives gamification badges. */
  momentum: MomentumStats;
  pace: PaceInsight;
  fillers: FillersInsight;
  voice: VoiceInsight;
  pauses: PausesInsight;
  structure: StructureInsight;
  /** Unified, time-sorted timeline of every timestamped event for the audio scrub strip. */
  timeline: TimelineEvent[];
  /** Sampled silence-vs-speech intensity points for a slim waveform display. */
  waveform: WaveformPoint[];
  /** Per-dimension scorecard with categorised tone. */
  scorecard: ScoreDimensionInsight[];
  /** AI-rewritten snippets next to user's original. */
  rewrites: RewriteInsight[];
  /** Practice drills generated by the coach. */
  drills: string[];
  /** Structured per-word pronunciation drills (LLM-generated only when
   *  the coach detected a pronunciation issue). */
  pronunciationDrills: Array<{
    word: string;
    ipa: string;
    practicePhrases: string[];
    tip: string;
  }>;
  /** Top moments — the parts of the take that worked. */
  highlights: Array<{ at: number; end?: number; note: string }>;
  /** ONE primary "do this next" action — replaces a list of 5 recs as the hero. */
  nextStep: NextStep | null;
  /** Up to 3 additional things to try, hidden under "Show more". */
  moreToTry: NextStep[];
  /** All issues, sorted by severity, preserved for the detail surface. */
  issues: Issue[];
  /** Raw payload preserved — power users / instructors / future export can still reach every byte. */
  raw: {
    finalResult: FinalResult | null;
    analysis: AnalysisResult | null;
  };
}

/* ─── Helpers ──────────────────────────────────────────────────────── */

function resolveFinal(payload: SpeechAnalysisPayload | null): FinalResult | null {
  if (!payload) return null;
  if (payload.result) return payload.result;
  if (Array.isArray(payload.scorecard)) return payload as unknown as FinalResult;
  return null;
}

function resolveAnalysis(payload: SpeechAnalysisPayload | null): AnalysisResult | null {
  if (!payload) return null;
  if (payload.analysisResult) return payload.analysisResult;
  return {
    wpm: payload.wpm,
    parselmouth: payload.parselmouth,
    vad_segments: payload.vad_segments,
    loudness: payload.loudness,
    opensmile_summary: payload.opensmile_summary,
    librosa_summary: payload.librosa_summary,
    filler_bursts: payload.filler_bursts,
    long_pauses: payload.long_pauses,
    fillers_llm: payload.fillers_llm,
    structure: payload.structure,
  };
}

function avgScorecard(items: ScorecardItem[]): number | null {
  if (!items.length) return null;
  let count = 0;
  const total = items.reduce((sum, item) => {
    if (typeof item.score === "number" && Number.isFinite(item.score)) {
      count += 1;
      return sum + item.score;
    }
    return sum;
  }, 0);
  return count > 0 ? Math.round(total / count) : null;
}

function emojiFor(score: number | null, delta: number | null, isFirstRun: boolean): string {
  if (score === null) return "";
  if (isFirstRun) return score >= 80 ? "🌟" : "";
  if (delta !== null && delta >= 5) return "📈";
  if (score >= 80) return "⭐";
  if (score >= 70) return "🎉";
  if (score >= 55) return "👍";
  return "";
}

function verdictAndHelper(
  score: number | null,
  delta: number | null,
  isFirstRun: boolean,
  weakest: string | null,
  strongest: string | null,
): { verdict: string; helper: string } {
  if (score === null) {
    return { verdict: "Scoring is still cooking.", helper: "Come back in a moment." };
  }
  if (isFirstRun) {
    if (score >= 80) {
      return {
        verdict: "Strong first take!",
        helper: strongest ? `${strongest} stood out.` : "Two more runs and your trend appears.",
      };
    }
    return {
      verdict: "Baseline set!",
      helper: `Your first run on file${weakest ? ` — biggest area to grow: ${weakest}.` : "."}`,
    };
  }
  const movedUp = delta !== null && delta >= 3;
  const movedDown = delta !== null && delta <= -3;
  if (score >= 80) {
    if (movedDown) return { verdict: "Still strong, slight dip.", helper: `${weakest ? `${weakest} pulled the average down.` : ""}` };
    return { verdict: "Sharpest run yet!", helper: strongest ? `${strongest} carried it.` : "Keep the rhythm." };
  }
  if (score >= 60) {
    if (movedUp) return { verdict: "Better than your last!", helper: strongest ? `${strongest} moved up.` : "Keep stacking reps." };
    if (movedDown) return { verdict: "Lost a little ground here.", helper: weakest ? `${weakest} regressed — see the focus area below.` : "" };
    return { verdict: "Solid middle ground.", helper: weakest ? `Push ${weakest} up to break the plateau.` : "" };
  }
  if (movedUp) return { verdict: "Climbing back!", helper: "Recovery starts somewhere. Try one more take." };
  return { verdict: "Lots to work with here.", helper: weakest ? `Focus on ${weakest} first.` : "Pick the lowest area below and try a focused take." };
}

function paceLabel(cat: BandCategory): string {
  switch (cat) {
    case "in-band":
      return "Comfy pace";
    case "near-band-low":
      return "A little slow";
    case "near-band-high":
      return "A little fast";
    case "far-low":
      return "Very slow";
    case "far-high":
      return "Speeding through";
    default:
      return "Not enough data";
  }
}

function paceAdvice(cat: BandCategory): string | null {
  switch (cat) {
    case "near-band-low":
    case "far-low":
      return "Try speeding up just a touch — keeps your listener engaged.";
    case "near-band-high":
    case "far-high":
      return "Slow down a bit — listeners catch more detail when you breathe between sentences.";
    default:
      return null;
  }
}

function fillerLabel(count: number | null, cat: Category): string {
  if (count === null) return "Not enough data";
  if (cat === "strong") return `Only ${count} filler${count === 1 ? "" : "s"}`;
  if (cat === "watch") return `${count} filler${count === 1 ? "" : "s"} — a few to trim`;
  return `${count} filler${count === 1 ? "" : "s"} — work on these`;
}

function fillerAdvice(cat: Category): string | null {
  if (cat === "strong") return null;
  if (cat === "watch") {
    return 'Try pausing one second before each new thought instead of saying "um" or "like".';
  }
  return 'Drill: pause for one slow breath before answering. Pauses sound smarter than "um".';
}

function pitchLabel(cat: BandCategory): string {
  switch (cat) {
    case "in-band":
      return "Lots of ups and downs";
    case "near-band-low":
      return "A bit flat";
    case "far-low":
      return "Pretty monotone";
    case "near-band-high":
    case "far-high":
      return "Big pitch swings";
    default:
      return "Not enough data";
  }
}

function pitchAdvice(cat: BandCategory): string | null {
  switch (cat) {
    case "near-band-low":
    case "far-low":
      return "Try emphasising one key word in each sentence — your pitch will follow naturally.";
    case "near-band-high":
    case "far-high":
      return "Big swings are great for emotion — make sure they land on the important words.";
    default:
      return null;
  }
}

function loudnessLabel(cat: BandCategory): string {
  switch (cat) {
    case "in-band":
      return "Steady volume";
    case "near-band-low":
    case "far-low":
      return "A bit quiet";
    case "near-band-high":
    case "far-high":
      return "A bit loud";
    default:
      return "Volume unclear";
  }
}

function loudnessAdvice(cat: BandCategory): string | null {
  switch (cat) {
    case "near-band-low":
    case "far-low":
      return "Move closer to the mic, or speak up just a touch.";
    case "near-band-high":
    case "far-high":
      return "Pull back from the mic a bit, or soften your voice a touch.";
    default:
      return null;
  }
}

function micLabel(cat: Category): string {
  if (cat === "strong") return "Sound was clean";
  if (cat === "watch") return "Mic clipped a little";
  return "Mic clipped a lot";
}

function micAdvice(cat: Category): string | null {
  if (cat === "strong") return null;
  return "Try moving farther from the mic so loud parts don't distort.";
}

function voicedLabel(cat: BandCategory): string {
  switch (cat) {
    case "in-band":
      return "Good balance of speech and pauses";
    case "near-band-low":
    case "far-low":
      return "Lots of silence";
    case "near-band-high":
    case "far-high":
      return "Almost non-stop speech";
    default:
      return "—";
  }
}

function pausesLabel(count: number, total: number): string {
  if (count === 0) return "No long pauses";
  if (count <= 2) return `${count} long pause${count === 1 ? "" : "s"}`;
  return `${count} long pauses — totaling ${Math.round(total)}s`;
}

function issueSeverityWeight(severity: Issue["severity"]): number {
  switch (severity) {
    case "high":
      return 0;
    case "medium":
      return 1;
    case "low":
      return 2;
    default:
      return 3;
  }
}

/**
 * Parse `Issue.when` strings into seconds.
 * Handles "0:42", "00:01:23", "0:42-0:48", "42s", "1m 5s", "around 0:42", bare number.
 */
export function parseIssueTime(input: string | undefined | null): number | null {
  if (!input || typeof input !== "string") return null;
  const text = input.toLowerCase().trim();
  const colon = text.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (colon) {
    const a = Number(colon[1]);
    const b = Number(colon[2]);
    const c = colon[3] ? Number(colon[3]) : null;
    if (c !== null) return a * 3600 + b * 60 + c;
    return a * 60 + b;
  }
  const minSec = text.match(/(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?/);
  if (minSec && (minSec[1] || minSec[2])) {
    const m = minSec[1] ? Number(minSec[1]) : 0;
    const s = minSec[2] ? Number(minSec[2]) : 0;
    if (m > 0 || s > 0) return m * 60 + s;
  }
  const bare = text.match(/^\s*(\d+(?:\.\d+)?)\s*$/);
  if (bare) {
    const v = Number(bare[1]);
    return Number.isFinite(v) ? v : null;
  }
  return null;
}

/* ─── Derived-metric helpers (client-side computation) ────────────── */

function buildMomentum(
  thisRunIso: string,
  siblingIsos: string[],
): MomentumStats {
  const now = new Date(thisRunIso);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const allIsos = [thisRunIso, ...siblingIsos];
  const inLast7 = allIsos.filter((iso) => {
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) && d >= sevenDaysAgo && d <= now;
  });
  const dayKeys = new Set(
    inLast7.map((iso) => {
      const d = new Date(iso);
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    }),
  );
  return {
    streakDays: dayKeys.size,
    runsThisWeek: inLast7.length,
    totalRuns: allIsos.length,
  };
}

function buildReaction(args: {
  score: number | null;
  deltaVsAvg: number | null;
  isPersonalBest: boolean;
  isFirstRun: boolean;
  strongest: string | null;
}): string {
  const { score, deltaVsAvg, isPersonalBest, isFirstRun, strongest } = args;
  if (score === null) return "Crunching the numbers…";
  if (isFirstRun) return score >= 80 ? "Strong first take!" : "Baseline set — nice start.";
  if (isPersonalBest) return "New personal best!";
  if (deltaVsAvg !== null && deltaVsAvg >= 8) return `Big jump${strongest ? ` — ${strongest} carried it.` : "!"}`;
  if (deltaVsAvg !== null && deltaVsAvg >= 3) return "Climbing — keep going.";
  if (score >= 80) return strongest ? `Sweet take — ${strongest} was on point.` : "Sweet take.";
  if (score >= 65) return "Solid run.";
  if (score >= 50) return "Got something to work with.";
  return "Tough one — one more rep and you'll see the trend.";
}

function buildWaveform(
  vadSegments: Array<{ start: number; end: number; duration?: number }> | undefined,
  finalResult: FinalResult | null,
): WaveformPoint[] {
  // We don't have raw amplitude in the client payload. As a stand-in we build a
  // "speech-density" wave: 1 where the user was speaking, 0 in silence. ~120
  // samples is enough for a slim strip.
  if (!vadSegments || vadSegments.length === 0) return [];
  const sampleCount = 120;
  const totalEnd = Math.max(...vadSegments.map((s) => s.end));
  if (!Number.isFinite(totalEnd) || totalEnd <= 0) return [];
  const points: WaveformPoint[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const at = (i / (sampleCount - 1)) * totalEnd;
    const onSpeech = vadSegments.some((seg) => at >= seg.start && at <= seg.end);
    // jitter intensity slightly using nearest filler / pause to keep the
    // strip from looking like a square wave. Pure visual nicety; no fake data.
    const baseline = onSpeech ? 0.55 : 0.12;
    points.push({ at, intensity: baseline });
  }
  // Inject small "peaks" where issues / top moments occurred (visual hint
  // before the user reads the labels). Only uses real timestamps.
  const peakSpots = new Set<number>();
  for (const moment of finalResult?.top_moments ?? []) {
    peakSpots.add(Math.round((moment.start / totalEnd) * (sampleCount - 1)));
  }
  for (const burst of (finalResult as unknown as { issues?: Array<{ when?: string }> })?.issues ?? []) {
    const t = parseIssueTime(burst.when);
    if (t !== null) peakSpots.add(Math.round((t / totalEnd) * (sampleCount - 1)));
  }
  return points.map((p, i) => ({
    at: p.at,
    intensity: peakSpots.has(i) ? Math.min(1, p.intensity + 0.4) : p.intensity,
  }));
}

/* ─── Main builder ─────────────────────────────────────────────────── */

interface BuildContext {
  /** Average score across the user's prior takes (excluding this one). */
  siblingAverage: number | null;
  /** Highest score across the user's prior takes (excluding this one). Null if first run. */
  siblingBest: number | null;
  /** True if this is the user's first scored speech run. */
  isFirstRun: boolean;
  /** Timestamps (ISO strings) of the user's prior takes; used for streak + weekly count. */
  siblingTimestamps: string[];
  /** This run's timestamp (ISO string). */
  thisRunTimestamp: string;
}

export function buildSpeechInsights(
  payload: SpeechAnalysisPayload | null,
  ctx: BuildContext,
): SpeechInsights {
  const finalResult = resolveFinal(payload);
  const metrics = resolveAnalysis(payload);

  // ─── Headline ───
  const score = finalResult?.scorecard ? avgScorecard(finalResult.scorecard) : null;
  const deltaVsAvg =
    score !== null && ctx.siblingAverage !== null
      ? Math.round(score - ctx.siblingAverage)
      : null;

  // ─── Scorecard ───
  const scorecard: ScoreDimensionInsight[] = (finalResult?.scorecard ?? []).map((item) => {
    const cat = categorize(item.score);
    return {
      name: item.name,
      score: Math.max(0, Math.min(100, item.score)),
      category: cat,
      label:
        cat === "strong"
          ? `${item.name} is a strength`
          : cat === "watch"
            ? `${item.name} is on the way up`
            : cat === "focus"
              ? `${item.name} is your growth area`
              : item.name,
      rationale: item.rationale ?? "",
    };
  });
  const strongest = scorecard
    .filter((s) => s.category === "strong")
    .sort((a, b) => b.score - a.score)[0]?.name.toLowerCase() ?? null;
  const weakest = scorecard
    .filter((s) => s.category === "focus" || s.category === "watch")
    .sort((a, b) => a.score - b.score)[0]?.name.toLowerCase() ?? null;

  const { verdict, helper } = verdictAndHelper(score, deltaVsAvg, ctx.isFirstRun, weakest, strongest);
  const emoji = emojiFor(score, deltaVsAvg, ctx.isFirstRun);

  // ─── Pace ───
  const wpm = metrics?.wpm ?? null;
  const wpmBand = categorizeBand(wpm, PACE_WPM);
  const pace: PaceInsight = {
    wpm,
    target: { min: PACE_WPM.min, max: PACE_WPM.max },
    bandCategory: wpmBand,
    category: bandToCategory(wpmBand),
    label: paceLabel(wpmBand),
    advice: paceAdvice(wpmBand),
  };

  // ─── Fillers ───
  const fillerCount = metrics?.fillers_llm?.total_count ?? null;
  const fillerRate = metrics?.fillers_llm?.rate_per_min ?? null;
  const fillerCat = categorizeCeiling(fillerRate, FILLER_RATE_PER_MIN);
  const fillers: FillersInsight = {
    count: fillerCount,
    ratePerMin: fillerRate,
    target: FILLER_RATE_PER_MIN.target,
    category: fillerCat,
    label: fillerLabel(fillerCount, fillerCat),
    advice: fillerAdvice(fillerCat),
    moments: metrics?.fillers_llm?.occurrences ?? [],
    bursts: metrics?.filler_bursts ?? [],
  };

  // ─── Voice ───
  // Pitch: prefer openSMILE eGeMAPS values; fall back to the Parselmouth-derived
  // F0 → semitone conversion (added in 2026-05 to cover cases where openSMILE
  // column names drift or the package returns empty LLDs for short clips).
  const pitchRange =
    metrics?.opensmile_summary?.pitch_semitone_range ??
    metrics?.parselmouth?.pitch_semitone_range ??
    null;
  const pitchBand = categorizeBand(pitchRange, PITCH_RANGE_SEMITONES);
  const loudVal = metrics?.loudness?.lufs_integrated ?? null;
  const loudBand = categorizeBand(loudVal, LOUDNESS_LUFS);
  const clipping = metrics?.opensmile_summary?.clipping_ratio ?? null;
  const micCat = categorizeCeiling(clipping, CLIPPING_RATIO);
  // Voiced ratio: openSMILE first, Parselmouth's voiced_frame_ratio second.
  const voicedRatio =
    metrics?.opensmile_summary?.voiced_ratio ??
    metrics?.parselmouth?.voiced_frame_ratio ??
    null;
  const voicedBand = categorizeBand(voicedRatio, VOICED_RATIO);
  const voice: VoiceInsight = {
    pitchVariety: bandToCategory(pitchBand),
    pitchLabel: pitchLabel(pitchBand),
    pitchAdvice: pitchAdvice(pitchBand),
    loudness: bandToCategory(loudBand),
    loudnessLabel: loudnessLabel(loudBand),
    loudnessAdvice: loudnessAdvice(loudBand),
    micQuality: micCat,
    micLabel: micLabel(micCat),
    micAdvice: micAdvice(micCat),
    voicedRatio: bandToCategory(voicedBand),
    voicedLabel: voicedLabel(voicedBand),
  };

  // ─── Pauses ───
  const longPauses = metrics?.long_pauses ?? [];
  const totalPauseSeconds = longPauses.reduce((sum, p) => sum + (p.duration ?? 0), 0);
  const pauses: PausesInsight = {
    count: longPauses.length,
    total: totalPauseSeconds,
    moments: longPauses.map((p) => ({ at: p.start, duration: p.duration ?? p.end - p.start })),
    label: pausesLabel(longPauses.length, totalPauseSeconds),
  };

  // ─── Structure ───
  const structure: StructureInsight = {
    opening: metrics?.structure?.opening_summary?.trim() || null,
    body: metrics?.structure?.overall_structure?.trim() || null,
    ending: metrics?.structure?.ending_summary?.trim() || null,
    fillerCommentary: metrics?.structure?.filler_commentary?.trim() || null,
    transitions:
      metrics?.structure?.transitions?.map((t) => ({
        at: t.at,
        note: t.note,
      })) ?? [],
  };

  // ─── Issues (sorted, preserved for detail surface) ───
  const issues = [...(finalResult?.issues ?? [])].sort(
    (a, b) => issueSeverityWeight(a.severity) - issueSeverityWeight(b.severity),
  );

  // ─── Unified timeline ───
  const timeline: TimelineEvent[] = [];
  for (const occ of fillers.moments) {
    timeline.push({
      kind: "filler",
      at: occ.start,
      severity: "low",
      label: occ.word,
      detail: `Filler word: "${occ.word}"`,
    });
  }
  for (const p of pauses.moments) {
    timeline.push({
      kind: "long-pause",
      at: p.at,
      severity: p.duration >= 2 ? "medium" : "low",
      label: `${p.duration.toFixed(1)}s pause`,
      detail: `Long pause: ${p.duration.toFixed(1)} seconds.`,
    });
  }
  for (const issue of issues) {
    const at = parseIssueTime(issue.when);
    if (at === null) continue;
    timeline.push({
      kind: "issue",
      at,
      severity: issue.severity,
      label: issue.dimension,
      detail: `${issue.what_happened} · Listen for: ${issue.how_to_fix}`,
    });
  }
  for (const moment of finalResult?.top_moments ?? []) {
    timeline.push({
      kind: "highlight",
      at: moment.start,
      to: moment.end,
      severity: null,
      label: "Strong moment",
      detail: moment.note,
    });
  }
  for (const trans of structure.transitions) {
    timeline.push({
      kind: "transition",
      at: trans.at,
      severity: null,
      label: "Transition",
      detail: trans.note,
    });
  }
  timeline.sort((a, b) => a.at - b.at);

  // ─── Rewrites ───
  const rewrites: RewriteInsight[] = (finalResult?.rewrites ?? []).map((r: Rewrite) => ({
    at: r.start,
    to: r.end,
    original: r.original,
    improved: r.improved,
  }));

  // ─── Drills ───
  const drills = finalResult?.drills ?? [];
  const pronunciationDrills = (finalResult?.pronunciation_drills ?? []).map(
    (d) => ({
      word: d.word,
      ipa: d.ipa,
      practicePhrases: d.practice_phrases ?? [],
      tip: d.tip,
    }),
  );

  // ─── Highlights ───
  const highlights: SpeechInsights["highlights"] = (finalResult?.top_moments ?? []).map(
    (m: TopMoment) => ({
      at: m.start,
      end: m.end,
      note: m.note,
    }),
  );

  // ─── Next step (ONE primary action) + more-to-try ───
  // Priority: highest-severity issue > weakest scorecard dimension > first drill
  const allNext: NextStep[] = [];
  for (const issue of issues) {
    allNext.push({
      title: issue.dimension,
      detail: issue.how_to_fix || issue.what_happened,
      severity: issue.severity,
    });
  }
  if (allNext.length === 0 && drills.length > 0) {
    drills.slice(0, 3).forEach((d) => {
      allNext.push({ title: "Try this drill", detail: d, severity: "medium" });
    });
  }
  const nextStep = allNext[0] ?? null;
  const moreToTry = allNext.slice(1, 4);

  // ─── Momentum / streak / runs-this-week ───
  const momentum = buildMomentum(ctx.thisRunTimestamp, ctx.siblingTimestamps);

  // ─── Personal best (this score >= all prior scores) ───
  const isPersonalBest =
    score !== null && (ctx.siblingBest === null || score >= ctx.siblingBest);

  // ─── Reaction line — short, kid-voiced. Picked by combo of delta + PB + strongest dim. ───
  const reaction = buildReaction({
    score,
    deltaVsAvg,
    isPersonalBest,
    isFirstRun: ctx.isFirstRun,
    strongest,
  });

  // ─── Waveform points (from vad_segments → sampled silence/speech intensity) ───
  const waveform = buildWaveform(metrics?.vad_segments ?? [], finalResult);

  return {
    headline: {
      score,
      emoji,
      verdict,
      helper,
      deltaVsAvg,
      isPersonalBest,
      reaction,
    },
    momentum,
    waveform,
    pace,
    fillers,
    voice,
    pauses,
    structure,
    timeline,
    scorecard,
    rewrites,
    drills,
    pronunciationDrills,
    highlights,
    nextStep,
    moreToTry,
    issues,
    raw: {
      finalResult,
      analysis: metrics,
    },
  };
}
