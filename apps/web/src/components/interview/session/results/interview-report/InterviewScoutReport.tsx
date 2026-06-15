"use client";

/**
 * Interview Scout Report — orchestrator.
 *
 * Mirrors the CV scout report philosophy (CarFax-style headline first, then
 * a chip index, scorecard, "try this next" callout, findings table, and
 * dimension diagnostics) but with interview-shaped data: 8 scoring
 * dimensions, per-question scores, and a full transcript.
 *
 * Zone order:
 *   1. Headline strip (score + verdict + meta)
 *   2. Dimension stoplight (8-chip index)
 *   3. Scorecard (4 headline-dimension tiles + talk-ratio / answer-length)
 *   4. Try this next (top weakness callout)
 *   5. Per-question findings (expandable table)
 *   6. Dimension diagnostics (collapsible per-dim coach notes)
 *   7. Transcript card (filterable user / AI turns)
 *   8. Raw metadata (debug detail — collapsed)
 *   9. Footer (start new / back to overview)
 */

import { useEffect, useMemo, useRef } from "react";
import { Sparkles } from "lucide-react";
import {
  Flex,
  Heading,
  Pill,
  Text,
  ToggleDetails,
  View,
} from "@instructure/ui";

import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";
import { CurriculumCompletionTrigger } from "@/components/curriculum/shared/CurriculumCompletionTrigger";
import {
  KeyValueGrid,
  ResultsFooter,
  ResultsShell,
  deriveResultsVerdict,
} from "@/components/results/ResultsShell";

import { HeadlineStrip } from "@/components/cv/session/results/cv-report/HeadlineStrip";
import { Zone } from "@/components/cv/session/results/cv-report/Zone";

import {
  SCORE_LABELS,
  type ScoreAverages,
  type ScoreField,
} from "@/lib/interview-metrics";
import { cn } from "@/lib/utils";
import type { MomentumStats } from "@/lib/insights/speech";

import { DimensionStoplight } from "./DimensionStoplight";
import { InterviewScorecard } from "./Scorecard";
import { PerQuestionTable, type PerQuestionRow } from "./PerQuestionTable";
import {
  DimensionDiagnostics,
  type DimensionComments,
} from "./DimensionDiagnostics";
import { TranscriptCard, type TranscriptTurn } from "./TranscriptCard";
import { ProcessingScreen } from "./ProcessingScreen";
import { emojiForReaction, formatDate, formatMillis } from "./helpers";
import { DIMENSION_META, DIMENSION_ORDER } from "./types";

export type InterviewScoutReportProps = {
  sessionId: string;
  status: string;
  hasScores: boolean;
  waitingForCompletion: boolean;
  prematureExit: boolean;
  overallAverage: number | null;
  latestAverage: number | null;
  averages: ScoreAverages;
  siblingDelta: number | null;
  isFirstRun: boolean;
  isPersonalBest: boolean;
  momentum: MomentumStats;
  durationMs: number | null;
  talkRatio: number | null;
  avgAnswerChars: number | null;
  cluster: string | null;
  role: string | null;
  createdAt: string;
  perQuestion: PerQuestionRow[];
  transcripts: TranscriptTurn[];
  dimensionComments: DimensionComments;
  raw: {
    conversationId: string | null;
    agentId: string | null;
    organizationId: string | null;
    userId: string;
    updatedAt: string;
    startedAt: string | null;
    endedAt: string | null;
    webhookEvents: number;
    transcriptCount: number;
    scoreCount: number;
    metadata: Record<string, unknown> | null;
    billedTokens: number | null;
  };
  curriculumClassId: string | null;
  curriculumLessonId: string | null;
};

export function InterviewScoutReport(props: InterviewScoutReportProps) {
  const {
    sessionId,
    status,
    hasScores,
    waitingForCompletion,
    prematureExit,
    overallAverage,
    latestAverage,
    averages,
    siblingDelta,
    isFirstRun,
    isPersonalBest,
    momentum,
    durationMs,
    talkRatio,
    avgAnswerChars,
    cluster,
    role,
    createdAt,
    perQuestion,
    transcripts,
    dimensionComments,
    raw,
    curriculumClassId,
    curriculumLessonId,
  } = props;

  const persistedRef = useRef(false);
  useEffect(() => {
    if (!hasScores || !curriculumClassId || !curriculumLessonId || persistedRef.current)
      return;
    persistedRef.current = true;
  }, [curriculumClassId, curriculumLessonId, hasScores]);

  const displayScore =
    latestAverage !== null ? latestAverage : overallAverage;

  const scoredDims = useMemo(
    () =>
      DIMENSION_ORDER.map((f) => ({ field: f, score: averages[f] })).filter(
        (d): d is { field: ScoreField; score: number } => d.score !== null,
      ),
    [averages],
  );

  // Show the processing screen when the call is still scoring. No scores
  // yet + status hasn't gone to errored/premature-exit yet. Must come
  // AFTER all hook calls to respect rules-of-hooks.
  if (waitingForCompletion) {
    return (
      <ProcessingScreen
        sessionId={sessionId}
        role={role}
        cluster={cluster}
      />
    );
  }

  const strongest =
    scoredDims.length > 0
      ? [...scoredDims].sort((a, b) => b.score - a.score)[0]
      : null;
  const weakest =
    scoredDims.length > 0
      ? [...scoredDims].sort((a, b) => a.score - b.score)[0]
      : null;

  const { verdict, helper } = deriveResultsVerdict({
    score: displayScore,
    delta: siblingDelta,
    module: "interview",
    firstRun: isFirstRun,
    strongest: strongest ? SCORE_LABELS[strongest.field].toLowerCase() : undefined,
    weakest: weakest ? SCORE_LABELS[weakest.field].toLowerCase() : undefined,
  });

  const emoji = emojiForReaction(
    displayScore,
    isPersonalBest,
    isFirstRun,
    siblingDelta,
  );

  const dimensionsScored = scoredDims.length;
  const totalDimensions = DIMENSION_ORDER.length;

  const fileName = role
    ? `${role}${cluster ? ` · ${cluster}` : ""}`
    : cluster
      ? cluster
      : `Interview · ${sessionId.slice(0, 6).toUpperCase()}`;

  // Try-this-next: weakest dim with the most coach commentary, or the
  // weakest scored dim outright.
  const topFocusField =
    weakest && weakest.score < 65
      ? weakest.field
      : (DIMENSION_ORDER.find(
          (f) => (dimensionComments[f]?.length ?? 0) > 0 && averages[f] !== null,
        ) ?? null);
  const topFocusComment = topFocusField
    ? dimensionComments[topFocusField]?.[0] ?? null
    : null;
  const topFocusMeta = topFocusField ? DIMENSION_META[topFocusField] : null;
  const topFocusScore = topFocusField ? averages[topFocusField] : null;

  return (
    <ResultsShell>
      {hasScores && curriculumClassId && curriculumLessonId ? (
        <CurriculumCompletionTrigger
          toolSessionId={sessionId}
          curriculumClassId={curriculumClassId}
          curriculumLessonId={curriculumLessonId}
        />
      ) : null}

      {curriculumClassId && curriculumLessonId ? (
        <ReturnToLesson className="gap-2" />
      ) : null}

      {/* 1. HEADLINE STRIP */}
      <Zone index={0}>
        <HeadlineStrip
          score={displayScore === null ? null : Math.round(displayScore)}
          emoji={emoji}
          verdict={verdict}
          helper={helper}
          fileName={fileName}
          createdAt={createdAt}
          sectionsPresent={dimensionsScored}
          totalSections={totalDimensions}
          sectionsLabel="dimensions scored"
          momentum={momentum}
          isPersonalBest={isPersonalBest}
          delta={siblingDelta}
          backHref="/interview/overview"
        />
      </Zone>

      {/* Status banners */}
      {waitingForCompletion ? (
        <Zone index={1}>
          <View
            as="div"
            background="primary"
            borderWidth="medium"
            borderColor="warning"
            borderRadius="medium"
            padding="medium"
          >
            <Flex alignItems="start" gap="small">
              <Flex.Item shouldGrow shouldShrink>
                <Heading variant="titleCardRegular" level="h2">
                  Waiting for scores
                </Heading>
                <View as="div" margin="x-small 0 0 0">
                  <Text size="small" color="secondary">
                    This session never finished streaming. Refresh in a moment —
                    we&apos;ll show your breakdown as soon as ElevenLabs posts the
                    final scores.
                  </Text>
                </View>
              </Flex.Item>
            </Flex>
          </View>
        </Zone>
      ) : null}
      {prematureExit ? (
        <Zone index={1}>
          <View
            as="div"
            background="primary"
            borderWidth="medium"
            borderColor="danger"
            borderRadius="medium"
            padding="medium"
          >
            <Flex alignItems="start" gap="small">
              <Flex.Item shouldGrow shouldShrink>
                <Heading variant="titleCardRegular" level="h2">
                  Call exited early
                </Heading>
                <View as="div" margin="x-small 0 0 0">
                  <Text size="small" color="secondary">
                    The call ended before scoring completed. Start a new run to
                    capture a full set of dimensions.
                  </Text>
                </View>
              </Flex.Item>
            </Flex>
          </View>
        </Zone>
      ) : null}

      {/* 2. DIMENSION STOPLIGHT */}
      <Zone index={2}>
        <DimensionStoplight averages={averages} />
      </Zone>

      {/* 3. SCORECARD */}
      <Zone index={3}>
        <InterviewScorecard
          content={averages.contentScore}
          technical={averages.technicalDepthScore}
          structure={averages.behavioralStructureScore}
          confidence={averages.confidenceScore}
          talkRatio={talkRatio}
          avgAnswerChars={avgAnswerChars}
        />
      </Zone>

      {/* 4. TRY THIS NEXT */}
      {topFocusField && topFocusMeta ? (
        <Zone index={4}>
          <View
            as="section"
            background="primary"
            borderWidth="medium"
            borderColor={topFocusScore !== null && topFocusScore < 45 ? "danger" : "info"}
            borderRadius="medium"
            padding="large"
          >
            <Flex alignItems="start" gap="medium">
              <Flex.Item>
                <span className="text-[32px]" aria-hidden>
                  <Sparkles className="size-8 text-[#0056D2]" />
                </span>
              </Flex.Item>
              <Flex.Item shouldGrow shouldShrink>
                <Text
                  size="small"
                  weight="weightImportant"
                  color="secondary"
                  transform="uppercase"
                >
                  Try this next
                </Text>
                <View as="div" margin="x-small 0 small 0">
                  <Heading variant="titleSection" level="h2">
                    Raise your {topFocusMeta.label.toLowerCase()} score
                  </Heading>
                </View>
                <p className="text-[16px] leading-relaxed text-[#2D3B45]">
                  {topFocusComment ??
                    `${topFocusMeta.label} is your lowest scored dimension at ${
                      topFocusScore !== null ? Math.round(topFocusScore) : "—"
                    }/100. ${topFocusMeta.hint} Lean into this on your next run.`}
                </p>
                <View as="div" margin="small 0 0 0">
                  <Flex gap="x-small" wrap="wrap">
                    <Flex.Item>
                      <Pill color="primary">{topFocusMeta.label}</Pill>
                    </Flex.Item>
                    <Flex.Item>
                      <Pill
                        color={
                          topFocusScore !== null && topFocusScore < 45
                            ? "danger"
                            : "warning"
                        }
                      >
                        {topFocusScore !== null
                          ? `${Math.round(topFocusScore)}/100`
                          : "Not scored"}
                      </Pill>
                    </Flex.Item>
                  </Flex>
                </View>
              </Flex.Item>
            </Flex>
          </View>
        </Zone>
      ) : null}

      {/* 5. PER-QUESTION FINDINGS */}
      <Zone index={5}>
        <PerQuestionTable rows={perQuestion} />
      </Zone>

      {/* 6. DIMENSION DIAGNOSTICS */}
      <Zone index={6}>
        <DimensionDiagnostics
          averages={averages}
          comments={dimensionComments}
        />
      </Zone>

      {/* 7. TRANSCRIPT */}
      <Zone index={7}>
        <TranscriptCard turns={transcripts} />
      </Zone>

      {/* 8. RAW METADATA — collapsed by default */}
      <Zone index={8}>
        <section className="rounded-lg border border-[#E8EAEC] bg-white">
          <div className="px-6 py-4">
            <ToggleDetails
              summary="Technical detail"
              fluidWidth
            >
              <View as="div" margin="small 0 0 0">
                <KeyValueGrid
                  rows={[
                    { label: "Session ID", value: sessionId },
                    { label: "Conversation ID", value: raw.conversationId ?? "—" },
                    { label: "Agent ID", value: raw.agentId ?? "—" },
                    {
                      label: "Organization ID",
                      value: raw.organizationId ?? "—",
                    },
                    { label: "User ID", value: raw.userId },
                    { label: "Status", value: status },
                    { label: "Created", value: formatDate(createdAt) },
                    { label: "Updated", value: formatDate(raw.updatedAt) },
                    {
                      label: "Started",
                      value: raw.startedAt ? formatDate(raw.startedAt) : "—",
                    },
                    {
                      label: "Ended",
                      value: raw.endedAt ? formatDate(raw.endedAt) : "—",
                    },
                    {
                      label: "Duration",
                      value: durationMs === null ? "—" : formatMillis(durationMs),
                    },
                    {
                      label: "Tokens billed",
                      value:
                        raw.billedTokens === null
                          ? "—"
                          : `${raw.billedTokens} TT${
                              durationMs !== null
                                ? ` · ${formatMillis(durationMs)}`
                                : ""
                            }`,
                    },
                    { label: "Webhook events", value: raw.webhookEvents },
                    {
                      label: "Transcripts captured",
                      value: raw.transcriptCount,
                    },
                    { label: "Scores recorded", value: raw.scoreCount },
                    { label: "Cluster (metadata)", value: cluster ?? "—" },
                    { label: "Role (metadata)", value: role ?? "—" },
                  ]}
                />
              </View>
              {raw.metadata && Object.keys(raw.metadata).length > 0 ? (
                <View as="div" margin="medium 0 0 0">
                  <Text
                    size="small"
                    weight="weightImportant"
                    color="secondary"
                    transform="uppercase"
                  >
                    Raw metadata
                  </Text>
                  <pre
                    className={cn(
                      "mt-2 max-h-[420px] overflow-auto rounded-[3px] border border-[#E8EAEC] bg-[#F8F9FA] px-4 py-3 text-[11px] leading-relaxed text-[#2D3B45]",
                    )}
                  >
                    {JSON.stringify(raw.metadata, null, 2)}
                  </pre>
                </View>
              ) : null}
            </ToggleDetails>
          </div>
        </section>
      </Zone>

      {/* 9. FOOTER */}
      <ResultsFooter
        primary={{ label: "Start new interview", href: "/interview/new" }}
        secondary={{ label: "Back to overview", href: "/interview/overview" }}
      />
    </ResultsShell>
  );
}
