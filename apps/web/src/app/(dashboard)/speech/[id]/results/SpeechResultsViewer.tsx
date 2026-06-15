"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Play } from "lucide-react";
import {
  Button,
  Flex,
  Heading,
  Pill,
  Text,
  ToggleDetails,
  View,
} from "@instructure/ui";

import {
  MomentumRow,
  ScoreHero,
  StatChip,
} from "@/components/results/gamification";
import {
  WavesurferPlayer,
  type WaveMarker,
  type WavesurferPlayerHandle,
} from "@/components/results/WavesurferPlayer";
import {
  ClarityViz,
  ConfidenceViz,
  DefaultBarViz,
  EnvironmentViz,
  ImpactViz,
  LoudnessTileViz,
  PausesViz,
  PitchViz,
  RubricTile,
  SpeedometerViz,
  StructureViz,
  pickRubricViz,
} from "@/components/results/gamification/rubric-tiles";
import { ResultsShell } from "@/components/results/ResultsShell";
import {
  buildSpeechInsights,
  type SpeechInsights,
} from "@/lib/insights/speech";
import type {
  AnalysisResult,
  FinalResult,
  Issue,
  SpeechAnalysisPayload,
} from "@/types/speech-analysis";
interface SpeechResultsViewerProps {
  sessionId: string;
  sessionMeta: {
    fileName: string;
    createdAt: string;
    endedAt: string | null;
    duration: number | null;
    audioFormat: string | null;
    audioSize: number | null;
    sampleRate: number | null;
    jobRole: string | null;
    cluster: string | null;
    script: string | null;
    title: string | null;
  };
  audioUrl: string | null;
  transcriptText: string;
  finalResult: FinalResult | null;
  metrics: AnalysisResult | null;
  overallScore: number | null;
  siblingDelta: number | null;
  isFirstRun: boolean;
  siblingAverage: number | null;
  siblingBest: number | null;
  siblingTimestamps: string[];
  /** @deprecated retained for backwards compat with caller; unused. */
  tab?: string;
  fromLesson: boolean;
  returnTo: string | null;
  curriculumClassId: string | null;
  curriculumLessonId: string | null;
}

function formatDate(input: string): string {
  const d = new Date(input);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function emojiForReaction(
  score: number | null,
  isPersonalBest: boolean,
  isFirstRun: boolean,
  delta: number | null,
): string {
  if (score === null) return "";
  if (isPersonalBest && !isFirstRun) return "🎉";
  if (isFirstRun) return score >= 80 ? "🌟" : "🌱";
  if (delta !== null && delta >= 8) return "📈";
  if (score >= 80) return "⭐";
  if (score >= 65) return "👍";
  return "💪";
}

export default function SpeechResultsViewer(props: SpeechResultsViewerProps) {
  const {
    sessionMeta,
    audioUrl,
    transcriptText,
    siblingAverage,
    siblingBest,
    siblingTimestamps,
    isFirstRun,
  } = props;

  // Single wavesurfer instance owns playback, waveform render, and bounded
  // [start,end] playback. Imperative handle so chips can drive it without
  // lifting state.
  const playerRef = useRef<WavesurferPlayerHandle | null>(null);
  // Scroll target for the audio surface. Every play action below the fold
  // (issue chips, rewrite chips, highlight chips, flow chapter chips)
  // smooth-scrolls back here so the user can see the waveform animate
  // and reach pause without scrolling up manually.
  const audioSectionRef = useRef<HTMLDivElement | null>(null);
  // Wavesurfer's measured duration (after audio decodes). Preferred over
  // sessionMeta.duration because the DB column is often null and even when
  // set it rounds to whole seconds. Used to anchor the Flow timeline's
  // per-chapter play-range chips.
  const [wsDuration, setWsDuration] = useState<number>(0);

  const payload = useMemo<SpeechAnalysisPayload | null>(() => {
    if (!props.finalResult && !props.metrics) return null;
    return {
      result: props.finalResult ?? undefined,
      analysisResult: props.metrics ?? undefined,
    } as SpeechAnalysisPayload;
  }, [props.finalResult, props.metrics]);

  const insights: SpeechInsights = useMemo(
    () =>
      buildSpeechInsights(payload, {
        siblingAverage,
        siblingBest,
        siblingTimestamps,
        isFirstRun,
        thisRunTimestamp: sessionMeta.createdAt,
      }),
    [
      payload,
      siblingAverage,
      siblingBest,
      siblingTimestamps,
      isFirstRun,
      sessionMeta.createdAt,
    ],
  );

  // Markers derived from the unified timeline. WavesurferPlayer renders them
  // as zero-width regions on the waveform.
  const markers: WaveMarker[] = useMemo(
    () =>
      insights.timeline.map((e) => ({
        at: e.at,
        kind: e.kind,
        label: e.detail ?? e.label,
      })),
    [insights.timeline],
  );

  const scrollToAudio = () => {
    audioSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };
  const handleSeek = (seconds: number) => {
    scrollToAudio();
    playerRef.current?.seek(seconds);
  };
  const playRange = (start: number, end: number) => {
    scrollToAudio();
    playerRef.current?.playRange(start, end);
  };

  // LoudnessTileViz: feed it the same low-fidelity intensity samples the
  // waveform was built from (vad_segments). Real per-frame RMS would need a
  // server-side compute step; this gets us a meaningful shape without the
  // browser-side AudioContext decode we previously paid for.
  const loudnessSeries = useMemo(
    () => insights.waveform.map((w) => w.intensity),
    [insights.waveform],
  );

  // ─── Derived display values for the 4 stat chips ───
  const paceMeterPct = ((insights.pace.wpm ?? 0) / 220) * 100;
  const paceTargetPct =
    ((insights.pace.target.min + insights.pace.target.max) / 2 / 220) * 100;
  const fillerMeterPct = Math.max(
    0,
    Math.min(100, ((insights.fillers.count ?? 0) / 15) * 100),
  );
  const fillerTargetPct = (insights.fillers.target / 15) * 100;
  const pitchMeterPct =
    insights.voice.pitchVariety === "strong"
      ? 90
      : insights.voice.pitchVariety === "watch"
        ? 55
        : 25;
  const pauseMeterPct = Math.max(
    0,
    Math.min(100, (insights.pauses.count / 8) * 100),
  );

  const reactionEmoji = emojiForReaction(
    insights.headline.score,
    insights.headline.isPersonalBest,
    isFirstRun,
    insights.headline.deltaVsAvg,
  );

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
            href="/speech/overview"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6B7280] transition-colors hover:text-[#2D3B45]"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Back to overview
          </Link>
        </Flex.Item>
        <Flex.Item>
          <Text size="small" color="secondary">
            {formatDate(sessionMeta.createdAt)}
            {sessionMeta.duration
              ? ` · ${formatTimestamp(sessionMeta.duration)}`
              : ""}
            {sessionMeta.jobRole ? ` · ${sessionMeta.jobRole}` : ""}
          </Text>
        </Flex.Item>
      </Flex>

      {/* ─── ZONE 1: HERO ─── */}
      <ScoreHero
        score={insights.headline.score}
        emoji={reactionEmoji}
        reaction={insights.headline.reaction}
        helper={insights.headline.helper}
      />

      <MomentumRow
        momentum={insights.momentum}
        isPersonalBest={insights.headline.isPersonalBest}
        deltaVsAvg={insights.headline.deltaVsAvg}
      />

      {/* ─── ZONE 2: AUDIO + WAVEFORM ───
            Wrapped in a div so we can scrollIntoView from below-the-fold
            play chips without coupling to InstUI's View ref API. */}
      {audioUrl ? (
        <div ref={audioSectionRef} className="scroll-mt-6">
          <View
            as="section"
            background="primary"
            borderWidth="small"
            borderColor="primary"
            borderRadius="medium"
            padding="medium"
          >
            <WavesurferPlayer
              ref={playerRef}
              audioUrl={audioUrl}
              markers={markers}
              height={80}
              onReady={(d) => setWsDuration(d)}
            />
          </View>
        </div>
      ) : (
        <View
          as="section"
          background="secondary"
          borderWidth="small"
          borderColor="primary"
          borderRadius="medium"
          padding="medium"
          textAlign="center"
        >
          <Text size="small" color="secondary">
            Audio wasn&apos;t stored for this take. Coach notes below still
            apply.
          </Text>
        </View>
      )}

      {/* ─── ZONE 3: 4 STAT CHIPS ─── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatChip
          label="Pace"
          value={
            insights.pace.wpm !== null ? Math.round(insights.pace.wpm) : "—"
          }
          unit="wpm"
          category={insights.pace.category}
          statusWord={insights.pace.label}
          meterPct={paceMeterPct}
          meterTargetPct={paceTargetPct}
        />
        <StatChip
          label="Fillers"
          value={insights.fillers.count ?? "—"}
          unit={insights.fillers.count === 1 ? "filler" : "fillers"}
          category={insights.fillers.category}
          statusWord={
            insights.fillers.category === "strong"
              ? "Crystal clear"
              : insights.fillers.category === "watch"
                ? "A few to trim"
                : "Work on these"
          }
          meterPct={fillerMeterPct}
          meterTargetPct={fillerTargetPct}
        />
        <StatChip
          label="Voice"
          value={
            insights.voice.pitchVariety === "strong"
              ? "Lively"
              : insights.voice.pitchVariety === "watch"
                ? "OK"
                : "Flat"
          }
          category={insights.voice.pitchVariety}
          statusWord={insights.voice.loudnessLabel}
          meterPct={pitchMeterPct}
        />
        <StatChip
          label="Pauses"
          value={insights.pauses.count}
          unit={insights.pauses.count === 1 ? "long pause" : "long pauses"}
          category={
            insights.pauses.count === 0
              ? "strong"
              : insights.pauses.count <= 2
                ? "watch"
                : "focus"
          }
          statusWord={
            insights.pauses.count === 0
              ? "Smooth flow"
              : insights.pauses.count <= 2
                ? "Few hesitations"
                : "Watch the pauses"
          }
          meterPct={pauseMeterPct}
        />
      </div>

      {/* ─── TRY THIS NEXT ─── */}
      {insights.nextStep ? (
        <View
          as="section"
          background="primary"
          borderWidth="medium"
          borderColor={
            insights.nextStep.severity === "high"
              ? "danger"
              : insights.nextStep.severity === "medium"
                ? "info"
                : "primary"
          }
          borderRadius="medium"
          padding="medium"
        >
          <Flex alignItems="start" gap="medium">
            <Flex.Item>
              <span className="text-[24px]" aria-hidden>
                ✨
              </span>
            </Flex.Item>
            <Flex.Item shouldGrow shouldShrink>
              <Text
                size="x-small"
                weight="weightImportant"
                color="secondary"
                transform="uppercase"
              >
                Try this next
              </Text>
              <View as="div" margin="xx-small 0 x-small 0">
                <Heading variant="titleCardLarge" level="h2">
                  {insights.nextStep.title}
                </Heading>
              </View>
              <Text>{insights.nextStep.detail}</Text>
            </Flex.Item>
          </Flex>
        </View>
      ) : null}

      {/* ─── COACH DETAILS DRAWER ─── */}
      <CoachDetailsGrid
        insights={insights}
        audioUrl={audioUrl}
        onSeek={handleSeek}
        onPlayRange={playRange}
        loudnessSeries={loudnessSeries}
        transcriptText={transcriptText}
        durationSec={wsDuration || sessionMeta.duration || 0}
      />

      {/* ─── TECHNICAL DETAIL (collapsed, for instructors) ─── */}
      <View
        as="section"
        background="primary"
        borderWidth="small"
        borderColor="primary"
        borderRadius="medium"
      >
        <View as="div" padding="medium">
          <ToggleDetails summary="Technical detail (instructor view)">
            <View as="div" margin="medium 0 0 0">
              <TechnicalDetail insights={insights} sessionMeta={sessionMeta} />
            </View>
          </ToggleDetails>
        </View>
      </View>

      {/* ─── FOOTER ─── */}
      <Flex
        justifyItems="space-between"
        alignItems="center"
        gap="medium"
        wrap="wrap"
      >
        <Flex.Item shouldGrow shouldShrink>
          <Text size="small" color="secondary">
            Want to give it another go? Your next take will recalibrate your
            overview.
          </Text>
        </Flex.Item>
        <Flex.Item>
          <Flex gap="x-small" wrap="wrap">
            <Flex.Item>
              <Button color="secondary" href="/speech/overview">
                Back to overview
              </Button>
            </Flex.Item>
            <Flex.Item>
              <Button color="primary" href="/speech/coach">
                Record another take
              </Button>
            </Flex.Item>
          </Flex>
        </Flex.Item>
      </Flex>
    </ResultsShell>
  );
}

/* ─── Coach details — collapsibles for issues / rewrites / drills / structure / transcript ─── */

function CoachDetailsGrid({
  insights,
  audioUrl,
  onSeek,
  onPlayRange,
  loudnessSeries,
  transcriptText,
  durationSec,
}: {
  insights: SpeechInsights;
  audioUrl: string | null;
  onSeek: (s: number) => void;
  onPlayRange: (start: number, end: number) => void;
  loudnessSeries: number[];
  transcriptText: string;
  durationSec: number;
}) {
  const hasStructure = Boolean(
    insights.structure.opening ||
    insights.structure.body ||
    insights.structure.ending ||
    insights.structure.fillerCommentary,
  );
  return (
    <div className="space-y-4">
      {/* Rubric tile grid — every dimension gets a viz that fits its data type */}
      {insights.scorecard.length > 0 ? (
        <View
          as="section"
          background="primary"
          borderWidth="small"
          borderColor="primary"
          borderRadius="medium"
        >
          <View
            as="div"
            padding="small medium"
            borderWidth="0 0 small 0"
            borderColor="primary"
          >
            <Heading variant="titleCardLarge" level="h3">
              Full scorecard
            </Heading>
          </View>
          <View as="div" padding="medium">
            <RubricTileGrid
              insights={insights}
              loudnessSeries={loudnessSeries}
            />
          </View>
        </View>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {/* Coach notes — right, ranked issues */}
        {insights.issues.length > 0 ? (
          <DetailCard
            title="Coach notes"
            badge={String(insights.issues.length)}
          >
            <ul className="space-y-3">
              {insights.issues.map((issue, i) => (
                <li
                  key={i}
                  className="rounded-md border border-[#E8EAEC] bg-white p-3"
                >
                  <IssueRow issue={issue} audioUrl={audioUrl} onSeek={onSeek} />
                </li>
              ))}
            </ul>
          </DetailCard>
        ) : null}

        {/* Rewrites — left, before/after pairs */}
        {insights.rewrites.length > 0 ? (
          <DetailCard
            title="Try saying it like this"
            subtitle="Smoother versions of what you said."
            badge={String(insights.rewrites.length)}
          >
            <ul className="space-y-4">
              {insights.rewrites.map((rw, i) => (
                <li key={i} className="space-y-2">
                  <RangePlayChip
                    start={rw.at}
                    end={rw.to}
                    onPlayRange={onPlayRange}
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-md border border-[#E8EAEC] bg-[#F6F7F9] p-3">
                      <Text
                        size="x-small"
                        weight="weightImportant"
                        color="secondary"
                        transform="uppercase"
                      >
                        You said
                      </Text>
                      <View as="div" margin="xxx-small 0 0 0">
                        <Text size="medium">{rw.original}</Text>
                      </View>
                    </div>
                    <div className="rounded-md border border-[#9CC5E6] bg-[#EDF5FC] p-3">
                      <Text
                        size="x-small"
                        weight="weightImportant"
                        color="brand"
                        transform="uppercase"
                      >
                        Try this
                      </Text>
                      <View as="div" margin="xxx-small 0 0 0">
                        <Text size="medium">{rw.improved}</Text>
                      </View>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </DetailCard>
        ) : null}

        {/* What you nailed — bespoke layout: numbered highlight rows with
            full-width prose. Index, not a count badge, anchors each item. */}
        {insights.highlights.length > 0 ? (
          <HighlightsCard
            highlights={insights.highlights}
            onPlayRange={onPlayRange}
          />
        ) : null}

        {/* How your take flowed — vertical timeline with stage beats and
            optional play-chapter buttons computed from audio duration. */}
        {hasStructure ? (
          <FlowTimelineCard
            structure={insights.structure}
            durationSec={durationSec}
            onPlayRange={onPlayRange}
          />
        ) : null}

        {/* Practice drills — bespoke: numbered rows with bold title and
            duration sticker. No play buttons (drills are read + run). */}
        {insights.drills.length > 0 ? (
          <DrillsCard drills={insights.drills} />
        ) : null}

        {/* Pronunciation drills — bespoke: per-word card with IPA, practice
            phrases, coach tip. Cheery empty state when LLM finds nothing. */}
        <PronunciationCard pronunciationDrills={insights.pronunciationDrills} />
      </div>

      {/* Long transcript — full width, collapsed by default */}
      {transcriptText ? (
        <View
          as="section"
          background="primary"
          borderWidth="small"
          borderColor="primary"
          borderRadius="medium"
        >
          <View as="div" padding="medium">
            <ToggleDetails
              summary={`Full transcript (${transcriptText.split(/\s+/).filter(Boolean).length} words)`}
            >
              <View as="div" margin="medium 0 0 0">
                <View
                  as="div"
                  background="secondary"
                  borderWidth="small"
                  borderColor="primary"
                  borderRadius="medium"
                  padding="medium"
                >
                  <p className="max-h-[420px] overflow-y-auto whitespace-pre-wrap text-[15px] leading-7 text-[#2D3B45]">
                    {transcriptText}
                  </p>
                </View>
              </View>
            </ToggleDetails>
          </View>
        </View>
      ) : null}
    </div>
  );
}

/** Always-visible card with a title row and optional subtitle / count badge. */
function DetailCard({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <View
      as="section"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
    >
      <View
        as="div"
        padding="small medium"
        borderWidth="0 0 small 0"
        borderColor="primary"
      >
        <Flex justifyItems="space-between" alignItems="center" gap="small">
          <Flex.Item shouldShrink shouldGrow>
            <Heading variant="titleCardLarge" level="h3">
              {title}
            </Heading>
            {subtitle ? (
              <View as="div" margin="xxx-small 0 0 0">
                <Text size="small" color="secondary">
                  {subtitle}
                </Text>
              </View>
            ) : null}
          </Flex.Item>
          {badge ? (
            <Flex.Item>
              <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-[#EDEEF0] px-2 py-[2px] text-[12px] font-semibold tabular-nums text-[#2D3B45]">
                {badge}
              </span>
            </Flex.Item>
          ) : null}
        </Flex>
      </View>
      <View as="div" padding="medium">
        {children}
      </View>
    </View>
  );
}

/* ───────────────────────────────────────────────────────────────────
   Bespoke detail cards — each uses the same InstUI View chrome (border,
   white background, medium radius, padded header) as the rest of the
   page, but the *internal* layout is purpose-built for the content
   type. The chrome makes them look like one family; the inner UX is
   different on purpose because the data is different.
   ─────────────────────────────────────────────────────────────────── */

function CardShell({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <View
      as="section"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
    >
      <View
        as="div"
        padding="small medium"
        borderWidth="0 0 small 0"
        borderColor="primary"
      >
        <Flex justifyItems="space-between" alignItems="center" gap="small">
          <Flex.Item shouldShrink shouldGrow>
            <Heading variant="titleCardLarge" level="h3">
              {title}
            </Heading>
            {subtitle ? (
              <View as="div" margin="xxx-small 0 0 0">
                <Text size="small" color="secondary">
                  {subtitle}
                </Text>
              </View>
            ) : null}
          </Flex.Item>
          {badge ? (
            <Flex.Item>
              <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-[#EDEEF0] px-2 py-[2px] text-[12px] font-semibold tabular-nums text-[#2D3B45]">
                {badge}
              </span>
            </Flex.Item>
          ) : null}
        </Flex>
      </View>
      <View as="div" padding="medium">
        {children}
      </View>
    </View>
  );
}

/* What you nailed — numbered moment rows with a range play chip and
   prose below it. Index circle anchors the eye; the chip and prose stay
   on separate lines so long notes don't push the chip out of frame. */
function HighlightsCard({
  highlights,
  onPlayRange,
}: {
  highlights: Array<{ at: number; end?: number; note: string }>;
  onPlayRange: (start: number, end: number) => void;
}) {
  return (
    <CardShell
      title="What you nailed"
      subtitle="Moments worth hearing again."
      badge={String(highlights.length)}
    >
      <ol className="divide-y divide-[#E8EAEC]">
        {highlights.map((h, i) => {
          const end = h.end ?? h.at + 4;
          return (
            <li
              key={i}
              className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
            >
              <span className="mt-[2px] flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0B7B3E] text-[12px] font-bold tabular-nums text-white">
                {i + 1}
              </span>
              <div className="flex-1">
                <RangePlayChip
                  start={h.at}
                  end={end}
                  onPlayRange={onPlayRange}
                />
                <View as="div" margin="x-small 0 0 0">
                  <Text size="medium">{h.note}</Text>
                </View>
              </div>
            </li>
          );
        })}
      </ol>
    </CardShell>
  );
}

/* How your take flowed — vertical timeline with stage beats. Each beat
   gets an optional play-range chip computed from the actual audio
   duration (opening = first 30%, body = full, ending = last 6s,
   fillers = no specific range). */
function FlowTimelineCard({
  structure,
  durationSec,
  onPlayRange,
}: {
  structure: {
    opening?: string | null;
    body?: string | null;
    ending?: string | null;
    fillerCommentary?: string | null;
  };
  durationSec: number;
  onPlayRange: (start: number, end: number) => void;
}) {
  const hasDuration = durationSec > 0;
  const stages: Array<{
    key: string;
    label: string;
    text: string;
    play?: [number, number];
  }> = [];
  if (structure.opening)
    stages.push({
      key: "opening",
      label: "Opening",
      text: structure.opening,
      play: hasDuration ? [0, Math.min(8, durationSec * 0.3)] : undefined,
    });
  if (structure.body)
    stages.push({
      key: "body",
      label: "Overall shape",
      text: structure.body,
      play: hasDuration ? [0, durationSec] : undefined,
    });
  if (structure.ending)
    stages.push({
      key: "ending",
      label: "How you ended",
      text: structure.ending,
      play: hasDuration
        ? [Math.max(0, durationSec - 6), durationSec]
        : undefined,
    });
  if (structure.fillerCommentary)
    stages.push({
      key: "filler",
      label: "On filler words",
      text: structure.fillerCommentary,
    });
  return (
    <CardShell
      title="How your take flowed"
      subtitle="The shape of your speech from start to end."
    >
      <ol className="relative space-y-5">
        {/* Vertical timeline rail */}
        <span
          aria-hidden
          className="absolute left-[7px] top-2 bottom-2 w-px bg-[#E8EAEC]"
        />
        {stages.map((s) => (
          <li key={s.key} className="relative pl-7">
            <span
              aria-hidden
              className="absolute left-0 top-[5px] block size-[15px] rounded-full border-[3px] border-[#0056D2] bg-white"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Text
                size="x-small"
                weight="weightImportant"
                color="secondary"
                transform="uppercase"
              >
                {s.label}
              </Text>
              {s.play ? (
                <RangePlayChip
                  start={s.play[0]}
                  end={s.play[1]}
                  onPlayRange={onPlayRange}
                />
              ) : null}
            </div>
            <View as="div" margin="x-small 0 0 0">
              <Text size="small">{s.text}</Text>
            </View>
          </li>
        ))}
      </ol>
    </CardShell>
  );
}

/* Practice drills — bespoke ledger inside the standard card chrome.
   Mono index `01` + bold title + body + duration on the right. */
function DrillsCard({ drills }: { drills: string[] }) {
  const parts = drills.map((d) => {
    const m = d.match(/^([^:(]+?)(?:\s*\(([^)]+)\))?\s*:\s*(.+)$/);
    return m
      ? { title: m[1].trim(), duration: m[2]?.trim() ?? "", body: m[3].trim() }
      : { title: "", duration: "", body: d };
  });
  return (
    <CardShell
      title="Practice drills"
      subtitle="Quick reps to run on your own."
      badge={String(drills.length)}
    >
      <ol className="divide-y divide-[#E8EAEC]">
        {parts.map((p, i) => (
          <li key={i} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-[12px] font-bold tabular-nums text-[#6B7280]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  {p.title ? (
                    <Text weight="weightImportant" size="medium">
                      {p.title}
                    </Text>
                  ) : null}
                  {p.duration ? (
                    <span className="inline-flex items-center rounded-md border border-[#E8EAEC] bg-[#F6F7F9] px-2 py-[1px] text-[11px] font-semibold uppercase tracking-wider tabular-nums text-[#6B7280]">
                      {p.duration}
                    </span>
                  ) : null}
                </div>
                <View as="div" margin={p.title ? "xxx-small 0 0 0" : "0"}>
                  <Text size="small">{p.body}</Text>
                </View>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </CardShell>
  );
}

/* Pronunciation drills — per-word card with word + IPA prominently, then
   practice phrases as a list and a coach tip. Empty state is a cheery
   one-liner so the section never reads as broken when the LLM finds
   nothing wrong. */
function PronunciationCard({
  pronunciationDrills,
}: {
  pronunciationDrills: SpeechInsights["pronunciationDrills"];
}) {
  if (pronunciationDrills.length === 0) {
    return (
      <CardShell title="Pronunciation drills">
        <div className="flex items-center gap-3 rounded-md border border-[#C7E9D2] bg-[#E4F2E8] p-3">
          <CheckCircle2
            className="size-5 shrink-0 text-[#0B7B3E]"
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <Text size="medium" weight="weightImportant">
              No pronunciation issues this time — clean delivery!
            </Text>
            <View as="div" margin="xxx-small 0 0 0">
              <Text size="small" color="secondary">
                Every word landed where it should. Keep that going.
              </Text>
            </View>
          </div>
        </div>
      </CardShell>
    );
  }
  return (
    <CardShell
      title="Pronunciation drills"
      subtitle="Words to practice before your next take."
      badge={String(pronunciationDrills.length)}
    >
      <ul className="space-y-3">
        {pronunciationDrills.map((d, i) => (
          <li
            key={i}
            className="rounded-md border border-[#E8EAEC] bg-white p-3"
          >
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[18px] font-bold tracking-tight text-[#2D3B45]">
                {d.word}
              </span>
              <span className="font-mono text-[14px] text-[#0056D2]">
                /{d.ipa.replace(/^\/+|\/+$/g, "")}/
              </span>
            </div>
            {d.practicePhrases.length > 0 ? (
              <View as="div" margin="x-small 0 0 0">
                <Text
                  size="x-small"
                  weight="weightImportant"
                  color="secondary"
                  transform="uppercase"
                >
                  Practice phrases
                </Text>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[14px] text-[#2D3B45]">
                  {d.practicePhrases.map((p, idx) => (
                    <li key={idx}>{p}</li>
                  ))}
                </ul>
              </View>
            ) : null}
            {d.tip ? (
              <View as="div" margin="x-small 0 0 0">
                <Text size="small" color="secondary">
                  <span className="font-semibold text-[#2D3B45]">Tip: </span>
                  {d.tip}
                </Text>
              </View>
            ) : null}
          </li>
        ))}
      </ul>
    </CardShell>
  );
}

function PlayChip({
  seconds,
  onSeek,
}: {
  seconds: number;
  onSeek: (s: number) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSeek(seconds)}
      className="inline-flex items-center gap-1.5 rounded-md border border-[#9CC5E6] bg-[#EDF5FC] px-2 py-[3px] text-[11px] font-semibold tabular-nums text-[#0056D2] transition-colors hover:bg-[#DCEAF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056D2]"
      aria-label={`Play from ${formatTimestamp(seconds)}`}
    >
      <Play className="size-3" aria-hidden />
      {formatTimestamp(seconds)}
    </button>
  );
}

/**
 * Play a bounded clip [start, end] — auto-pauses when the playhead reaches `end`.
 * Used in rewrites and "what you nailed" so the student hears only the moment in
 * question and the audio doesn't drift off into the rest of the take.
 */
function RangePlayChip({
  start,
  end,
  onPlayRange,
}: {
  start: number;
  end: number;
  onPlayRange: (start: number, end: number) => void;
}) {
  const safeEnd = Math.max(start + 0.5, end);
  return (
    <button
      type="button"
      onClick={() => onPlayRange(start, safeEnd)}
      className="inline-flex items-center gap-1.5 rounded-md border border-[#9CC5E6] bg-[#EDF5FC] px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[#0056D2] transition-colors hover:bg-[#DCEAF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056D2]"
      aria-label={`Play from ${formatTimestamp(start)} to ${formatTimestamp(safeEnd)}`}
    >
      <Play className="size-3" aria-hidden />
      {formatTimestamp(start)} → {formatTimestamp(safeEnd)}
    </button>
  );
}

/**
 * Renders the scorecard as a grid of rubric tiles. Each dimension gets a
 * viz that matches the data type (speedometer for pace, ring for impact,
 * gauge for confidence, etc.). Falls back to a horizontal bar if name
 * doesn't match a known rubric.
 */
function RubricTileGrid({
  insights,
  loudnessSeries,
}: {
  insights: SpeechInsights;
  loudnessSeries: number[];
}) {
  const a = insights.raw.analysis;
  // Prefer openSMILE; fall back to Parselmouth-derived F0 semitone range.
  const pitchRange =
    a?.opensmile_summary?.pitch_semitone_range ??
    a?.parselmouth?.pitch_semitone_range ??
    null;
  const clipping = a?.opensmile_summary?.clipping_ratio ?? null;
  // structure section sizes proxy: count words in opening / body / ending strings
  // (real fix would be word-level timestamps; this gives a visual proxy)
  const struct = insights.structure;
  const lens = [struct.opening, struct.body, struct.ending].map((t) =>
    t ? t.split(/\s+/).length : 0,
  );
  const total = Math.max(1, lens[0] + lens[1] + lens[2]);
  const transitions = struct.transitions ?? [];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {insights.scorecard.map((s) => {
        const key = pickRubricViz(s.name);
        let visual: React.ReactNode;
        switch (key) {
          case "pace":
            visual = (
              <SpeedometerViz
                value={insights.pace.wpm}
                category={s.category}
                bandMin={insights.pace.target.min}
                bandMax={insights.pace.target.max}
                unit="wpm"
              />
            );
            break;
          case "pauses":
            visual = (
              <PausesViz
                pauses={insights.pauses.moments}
                totalDuration={
                  a?.loudness?.sample_rate ? insights.pauses.total + 30 : 30
                }
                category={s.category}
              />
            );
            break;
          case "loudness":
            visual = (
              <LoudnessTileViz series={loudnessSeries} category={s.category} />
            );
            break;
          case "pitch":
            visual = <PitchViz pitchRange={pitchRange} category={s.category} />;
            break;
          case "confidence":
            visual = <ConfidenceViz score={s.score} category={s.category} />;
            break;
          case "clarity":
            visual = <ClarityViz score={s.score} category={s.category} />;
            break;
          case "structure":
            visual = (
              <StructureViz
                openingPct={lens[0] / total}
                bodyPct={lens[1] / total}
                endingPct={lens[2] / total}
                transitions={transitions}
                category={s.category}
                duration={
                  insights.timeline.length > 0
                    ? Math.max(...insights.timeline.map((t) => t.at))
                    : 30
                }
              />
            );
            break;
          case "impact":
            visual = <ImpactViz score={s.score} category={s.category} />;
            break;
          case "environment":
            visual = (
              <EnvironmentViz clippingRatio={clipping} category={s.category} />
            );
            break;
          default:
            visual = <DefaultBarViz score={s.score} category={s.category} />;
        }
        return (
          <RubricTile
            key={s.name}
            name={s.name}
            score={s.score}
            category={s.category}
            rationale={s.rationale}
            visual={visual}
          />
        );
      })}
    </div>
  );
}

function IssueRow({
  issue,
  audioUrl,
  onSeek,
}: {
  issue: Issue;
  audioUrl: string | null;
  onSeek: (s: number) => void;
}) {
  const seconds = parseDisplayTime(issue.when);
  return (
    <div>
      <Flex alignItems="center" gap="x-small" wrap="wrap">
        <Flex.Item>
          <Pill
            color={
              issue.severity === "high"
                ? "danger"
                : issue.severity === "medium"
                  ? "warning"
                  : "info"
            }
          >
            {issue.dimension}
          </Pill>
        </Flex.Item>
        {audioUrl && seconds !== null ? (
          <Flex.Item>
            <PlayChip seconds={seconds} onSeek={onSeek} />
          </Flex.Item>
        ) : null}
      </Flex>
      <View as="div" margin="x-small 0 0 0">
        <Text weight="weightImportant" size="medium">
          {issue.what_happened}
        </Text>
      </View>
      {issue.how_to_fix ? (
        <View as="div" margin="xxx-small 0 0 0">
          <Text size="medium">
            <span className="font-semibold">Try: </span>
            {issue.how_to_fix}
          </Text>
        </View>
      ) : null}
    </div>
  );
}

/** Parse loose LLM-generated time strings into seconds. The coach's `when`
 *  field is freeform text. We've seen: "0:05", "5s", "5 seconds", "around
 *  0:15", "12.3s", "12-15s" etc. Best-effort: prefer mm:ss, then plain
 *  seconds, otherwise null. */
function parseDisplayTime(input: string | undefined): number | null {
  if (!input) return null;
  // mm:ss(:ss) wins
  const mmss = input.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (mmss) {
    const a = Number(mmss[1]);
    const b = Number(mmss[2]);
    const c = mmss[3] ? Number(mmss[3]) : null;
    return c !== null ? a * 3600 + b * 60 + c : a * 60 + b;
  }
  // Fallback: first number followed by "s" (5s, 12.3s, 5 seconds)
  const secs = input.match(/(\d+(?:\.\d+)?)\s*(?:s\b|sec|second)/i);
  if (secs) return Number(secs[1]);
  // Pure number ≤ 600 — treat as seconds (LLM sometimes writes "12" alone)
  const num = input.match(/^\s*(\d+(?:\.\d+)?)\s*$/);
  if (num && Number(num[1]) <= 600) return Number(num[1]);
  return null;
}

function TechnicalDetail({
  insights,
  sessionMeta,
}: {
  insights: SpeechInsights;
  sessionMeta: SpeechResultsViewerProps["sessionMeta"];
}) {
  const a = insights.raw.analysis;
  const parselmouth = a?.parselmouth;
  const opensmile = a?.opensmile_summary;
  const librosa = a?.librosa_summary;
  return (
    <Flex direction="column" gap="medium">
      <Flex.Item>
        <TechBlock
          title="Session"
          rows={[
            ["File", sessionMeta.fileName],
            [
              "Duration",
              sessionMeta.duration
                ? formatTimestamp(sessionMeta.duration)
                : "—",
            ],
            ["Audio format", sessionMeta.audioFormat ?? "—"],
            [
              "Audio size",
              sessionMeta.audioSize !== null &&
              sessionMeta.audioSize !== undefined
                ? `${(sessionMeta.audioSize / 1024 / 1024).toFixed(2)} MB`
                : "—",
            ],
            [
              "Sample rate",
              sessionMeta.sampleRate ? `${sessionMeta.sampleRate} Hz` : "—",
            ],
            ["Job role", sessionMeta.jobRole ?? "—"],
            ["Cluster", sessionMeta.cluster ?? "—"],
          ]}
        />
      </Flex.Item>
      <Flex.Item>
        <TechBlock
          title="Loudness & pitch"
          rows={[
            [
              "WPM",
              typeof a?.wpm === "number" && Number.isFinite(a.wpm)
                ? Math.round(a.wpm)
                : "—",
            ],
            [
              "Loudness (integrated)",
              a?.loudness?.lufs_integrated !== undefined
                ? `${a.loudness.lufs_integrated.toFixed(1)} LUFS`
                : "—",
            ],
            [
              "Loudness range",
              a?.loudness?.loudness_range !== null &&
              a?.loudness?.loudness_range !== undefined
                ? `${a.loudness.loudness_range.toFixed(1)} LU`
                : "—",
            ],
            [
              "Pitch mean (semitones)",
              (
                opensmile?.pitch_semitone_mean ??
                parselmouth?.pitch_semitone_mean
              )?.toFixed(2) ?? "—",
            ],
            [
              "Pitch range (semitones)",
              (
                opensmile?.pitch_semitone_range ??
                parselmouth?.pitch_semitone_range
              )?.toFixed(2) ?? "—",
            ],
            [
              "Voiced ratio",
              opensmile?.voiced_ratio !== undefined
                ? `${Math.round(opensmile.voiced_ratio * 100)}%`
                : "—",
            ],
          ]}
        />
      </Flex.Item>
      {parselmouth ? (
        <Flex.Item>
          <TechBlock
            title="Voice quality"
            rows={[
              ["Sample rate", `${parselmouth.sample_rate} Hz`],
              [
                "Jitter",
                parselmouth.jitter_local !== null &&
                parselmouth.jitter_local !== undefined
                  ? parselmouth.jitter_local.toFixed(4)
                  : "—",
              ],
              [
                "Shimmer",
                parselmouth.shimmer_local !== null &&
                parselmouth.shimmer_local !== undefined
                  ? parselmouth.shimmer_local.toFixed(4)
                  : "—",
              ],
              [
                "HNR (dB)",
                parselmouth.hnr_db !== null && parselmouth.hnr_db !== undefined
                  ? parselmouth.hnr_db.toFixed(1)
                  : "—",
              ],
              [
                "Voiced frame ratio",
                parselmouth.voiced_frame_ratio !== null &&
                parselmouth.voiced_frame_ratio !== undefined
                  ? `${Math.round(parselmouth.voiced_frame_ratio * 100)}%`
                  : "—",
              ],
              ["F1 mean (Hz)", parselmouth.f1_mean_hz ?? "—"],
              ["F2 mean (Hz)", parselmouth.f2_mean_hz ?? "—"],
              ["F3 mean (Hz)", parselmouth.f3_mean_hz ?? "—"],
            ]}
          />
        </Flex.Item>
      ) : null}
      {librosa ? (
        <Flex.Item>
          <TechBlock
            title="Librosa cross-check"
            rows={[
              ["Duration", `${librosa.duration_s.toFixed(2)}s`],
              ["RMS mean", librosa.rms_mean.toFixed(4)],
              ["Pitch range", librosa.pitch_semitone_range.toFixed(2)],
              ["Voiced ratio", `${Math.round(librosa.voiced_ratio * 100)}%`],
            ]}
          />
        </Flex.Item>
      ) : null}
      {opensmile?.functionals && opensmile.functionals.length > 0 ? (
        <Flex.Item>
          <details>
            <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6B7280] hover:text-[#2D3B45]">
              openSMILE functionals ({opensmile.functionals.length})
            </summary>
            <ul className="mt-3 grid gap-y-1 sm:grid-cols-2">
              {opensmile.functionals.map((f, i) => (
                <li
                  key={`${f.name}-${i}`}
                  className="flex items-center justify-between gap-3 border-b border-[#E8EAEC] py-1.5"
                >
                  <span className="truncate text-[12px] text-[#2D3B45]">
                    {f.name}
                  </span>
                  <span className="text-[12px] tabular-nums text-[#6B7280]">
                    {Number.isFinite(f.value) ? f.value.toFixed(4) : "—"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        </Flex.Item>
      ) : null}
    </Flex>
  );
}

function TechBlock({
  title,
  rows,
}: {
  title: string;
  rows: Array<[string, React.ReactNode]>;
}) {
  return (
    <div>
      <Text
        size="x-small"
        weight="weightImportant"
        color="secondary"
        transform="uppercase"
      >
        {title}
      </Text>
      <dl className="mt-2 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div
            key={k}
            className="flex items-center justify-between gap-3 border-b border-[#E8EAEC] py-1.5"
          >
            <dt className="text-[12px] text-[#6B7280]">{k}</dt>
            <dd className="text-[12px] tabular-nums text-[#2D3B45]">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
