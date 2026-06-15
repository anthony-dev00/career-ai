import { withLLMSpan } from "@thorneai/logger";
import { SOURCE_MODULES } from "@thorneai/cost-sink";

import { speechCoachAgent } from "../../agents/speech";
import { coachReportSchema, type CoachReport, type FeaturesPayload, type SlideContent, type SlideTimestamp } from "./schemas";
import { formatWordChunks } from "./prompt-utils";

function fmtNum(value: unknown): string {
  if (value === null || value === undefined) return "n/a";
  if (typeof value === "number") return value.toFixed(2);
  return String(value);
}

function formatAudioFeatures(features: FeaturesPayload): string {
  const { opensmile, librosa, loudness, vad, long_pauses, wpm } = features;
  const totalSpeech = vad.reduce((sum, seg) => sum + seg.duration, 0);
  const longPausePreview = long_pauses
    .slice(0, 15)
    .map((p) => `${p.start.toFixed(2)}-${p.end.toFixed(2)}s`)
    .join(", ");

  const lines = [
    `Words: ${features.wpm > 0 ? Math.round((wpm / 60) * totalSpeech) : "n/a"} | Pace: ${fmtNum(wpm)} wpm`,
    `Loudness (LUFS): ${fmtNum(loudness?.lufs_integrated)}, range: ${fmtNum(loudness?.loudness_range)}`,
    `Voice: pitch mean ${fmtNum(opensmile.pitch_semitone_mean)}, range ${fmtNum(opensmile.pitch_semitone_range)}, voiced ratio ${fmtNum(opensmile.voiced_ratio)}`,
    `Energy: RMS mean ${fmtNum(opensmile.rms_mean)}, flux ${fmtNum(opensmile.spectral_flux_mean)}, clipping ratio ${fmtNum(opensmile.clipping_ratio)}`,
    `Speech segments: ${vad.length} covering ~${totalSpeech.toFixed(2)}s (first few: ${vad.slice(0, 10).map((s) => `${s.start.toFixed(2)}-${s.end.toFixed(2)}s`).join("; ") || "none"})`,
    `Long pauses (>=1.5s): ${longPausePreview || "none detected"}`,
    `Librosa spectral flux mean ${fmtNum(librosa.spectral_flux_mean)}, loudness mean ${fmtNum(librosa.loudness_mean)}`,
  ];

  if (long_pauses.length > 15) {
    lines.push(`...${long_pauses.length - 15} additional long pauses not shown`);
  }

  return lines.join("\n");
}


function formatVadSegments(
  segments: Array<{ start: number; end: number; duration: number }>,
  limit = 80,
): string {
  if (!segments.length) return "No VAD segments provided.";
  const total = segments.length;
  const totalSpeech = segments.reduce((sum, s) => sum + s.duration, 0);
  const preview = segments
    .slice(0, limit)
    .map((s) => `${s.start.toFixed(2)}-${s.end.toFixed(2)}s (${s.duration.toFixed(2)}s)`)
    .join("\n");
  const suffix = total > limit ? `\n...${total - limit} additional segments not shown` : "";
  return `Segments: ${total} (speech ~${totalSpeech.toFixed(2)}s)\n${preview}${suffix}`;
}

function formatPreferences(prefs: Record<string, unknown>): string {
  const skipKeys = new Set(["transcript_json", "full_transcript"]);
  const lines = Object.entries(prefs)
    .filter(([k, v]) => !skipKeys.has(k) && v !== null && v !== undefined && v !== "" && !Array.isArray(v))
    .map(([k, v]) => `${k}: ${v}`);
  return lines.length ? lines.join("\n") : "No preferences provided.";
}

function formatSlideContent(slides: SlideContent[]): string {
  return slides
    .map((s) => `Slide ${s.slide_number}${s.title ? ` — ${s.title}` : ""}: ${s.text}`)
    .join("\n");
}

function segmentTranscriptBySlide(
  words: Array<{ word: string; start: number; end: number }>,
  slides: SlideContent[],
  timestamps: SlideTimestamp[],
  recordingDurationS: number,
): Array<{ slide: SlideContent; segment: string; start_s: number; end_s: number }> {
  // Treat timestamps as an ordered sequence of "entered slide X at T ms".
  // Each entry's interval runs until the next entry (or end of recording).
  // This correctly handles back-navigation: the same slide_number can appear
  // multiple times and each visit contributes its own word interval.
  const sorted = [...timestamps].sort((a, b) => a.offset_ms - b.offset_ms);

  // Build per-slide word accumulator using chronological intervals.
  const slideWords = new Map<number, string[]>();
  const slideFirstEntry = new Map<number, number>(); // earliest start_s per slide
  const slideLastExit = new Map<number, number>();   // latest end_s per slide

  for (let i = 0; i < sorted.length; i++) {
    const { slide_number, offset_ms } = sorted[i];
    const start_s = offset_ms / 1000;
    const end_s = i + 1 < sorted.length ? sorted[i + 1].offset_ms / 1000 : recordingDurationS;

    const interval = words
      .filter((w) => w.start >= start_s && w.start < end_s)
      .map((w) => w.word);

    if (!slideWords.has(slide_number)) slideWords.set(slide_number, []);
    slideWords.get(slide_number)!.push(...interval);

    if (!slideFirstEntry.has(slide_number) || start_s < slideFirstEntry.get(slide_number)!) {
      slideFirstEntry.set(slide_number, start_s);
    }
    if (!slideLastExit.has(slide_number) || end_s > slideLastExit.get(slide_number)!) {
      slideLastExit.set(slide_number, end_s);
    }
  }

  // Emit one segment per slide in the original slide order, including slide 0
  // which always starts at 0 even if it has no explicit timestamp entry.
  const segments: Array<{ slide: SlideContent; segment: string; start_s: number; end_s: number }> = [];

  for (let idx = 0; idx < slides.length; idx++) {
    const slide = slides[idx];
    const isFirst = idx === 0;

    if (!isFirst && !slideFirstEntry.has(slide.slide_number)) continue;

    const start_s = isFirst ? (slideFirstEntry.get(slide.slide_number) ?? 0) : slideFirstEntry.get(slide.slide_number)!;
    const end_s = slideLastExit.get(slide.slide_number) ?? recordingDurationS;

    // For slide 0 with no timestamp entry, collect words from 0 to first transition.
    const text = isFirst && !slideWords.has(slide.slide_number)
      ? words
          .filter((w) => w.start >= 0 && w.start < end_s)
          .map((w) => w.word)
          .join(" ")
          .trim()
      : (slideWords.get(slide.slide_number) ?? []).join(" ").trim();

    segments.push({ slide, segment: text, start_s, end_s });
  }

  return segments;
}

function formatSegmentedSlides(
  segments: Array<{ slide: SlideContent; segment: string; start_s: number; end_s: number }>,
): string {
  return segments
    .map(({ slide, segment, start_s, end_s }) => {
      const dur = end_s - start_s;
      const title = slide.title ? ` — ${slide.title}` : "";
      const transcript = segment || "(no speech detected for this slide)";
      return `Slide ${slide.slide_number}${title} (${start_s.toFixed(1)}s–${end_s.toFixed(1)}s, ${dur.toFixed(1)}s)\nExpected content: ${slide.text}\nSpoken: ${transcript}`;
    })
    .join("\n\n");
}

export async function runCoach(
  transcriptText: string,
  words: Array<{ word: string; start: number; end: number; confidence?: number }>,
  features: FeaturesPayload,
  preferences: Record<string, unknown>,
  pronunciationErrors: Array<{ word: string; start: number; end: number; probability: number }> = [],
  slideContent: SlideContent[] | null = null,
  slideTimestamps: SlideTimestamp[] | null = null,
): Promise<CoachReport> {
  const dimensions = "Pace, Pauses, Clarity, Variety, Confidence, Loudness, Structure, Impact, Environment";

  let slideSection: string;
  if (slideContent && slideContent.length > 0) {
    if (slideTimestamps && slideTimestamps.length > 0) {
      const recordingDurationS = features.opensmile.duration_s || 0;
      const segments = segmentTranscriptBySlide(words, slideContent, slideTimestamps, recordingDurationS);
      slideSection = `\nPresentation slides with per-slide transcript segments (${slideContent.length} slides):\n${formatSegmentedSlides(segments)}\n\nSlide coverage instructions:\n- Compute slide_coverage_score (0-100): how well the spoken delivery covered each slide's key points.\n- Return slide_feedback as an array with one entry per slide: slide_number, coverage_note (did the speaker address this slide?), pacing_note (too fast / too slow / on point).\n`;
    } else {
      slideSection = `\nPresentation slides (expected content, ${slideContent.length} slides):\n${formatSlideContent(slideContent)}\n\nSlide coverage instructions:\n- Compute slide_coverage_score (0-100): how well the spoken delivery covered the key points in the slides.\n- Return slide_feedback as an array with one entry per slide: slide_number, coverage_note (did the speaker address this slide?), pacing_note (too fast / too slow / on point for this slide).\n`;
    }
  } else {
    slideSection = "\nNo slides uploaded — omit slide_coverage_score and return slide_feedback as [].";
  }

  const userMessage = `
You are producing a JSON CoachReport. Keep responses concise, grounded in timestamps, and aligned to user goals.

Transcript (full text):
${transcriptText}

Word timings (chronological, grouped, capped at 5k words):
${formatWordChunks(words)}

Audio snapshot:
${formatAudioFeatures(features)}

Voice activity summary:
${formatVadSegments(features.vad)}

Preferences / targets:
${formatPreferences(preferences)}
${slideSection}
Output expectations:
- Scorecard: 0-100 with one-line rationale for each: ${dimensions}.
- Issues: max 8, prioritized, include timestamp(s), severity, what happened, why it matters, how to fix, and one short drill.
- Top moments: 3-5 with start/end and note.
- Rewrites: 3-5 before/after lines with timestamps.
- Drills: 3 daily drills (2-5 minutes each).
- Targets: personalize WPM/fillers/LUFS if preferences suggest.
- Vocabulary: 3-5 vocabulary upgrade recommendations. For each, provide the exact phrase the speaker used (original), a stronger professional alternative (suggested), and a one-line reason. Tailor to industry if job_role or cluster is set in preferences.
- Pronunciation drills: only generate these if pronunciation errors are listed below. For each error, provide: word (the exact word), ipa (IPA transcription), practice_phrases (2-3 short example sentences), tip (one coaching tip). Return as pronunciation_drills array. If no errors are listed, return an empty array.
Tone: encouraging, direct, specific. Produce valid JSON only.
${pronunciationErrors.length > 0
  ? `\nPronunciation errors detected (word, timestamp, score 0–1 where lower = worse):\n${JSON.stringify(pronunciationErrors, null, 2)}`
  : "\nNo pronunciation errors detected — return pronunciation_drills as []."}
`;

  // Outer-wrap the Mastra agent.generate so cost emission tags this run
  // with SPEECH_COACH for per-feature dashboard rollup. Mastra strips
  // experimental_telemetry on Agent.generate, so the outer span is the
  // only path that tags source_module.
  const result = await withLLMSpan(
    {
      system: "openai",
      model: process.env.SPEECH_AGENT_MODEL ?? "gpt-5-mini",
      operation: "chat",
      sourceModule: SOURCE_MODULES.SPEECH_COACH,
      sourceType: "speech_coach_session",
    },
    async () => {
      const r = await speechCoachAgent.generate(userMessage, {
        structuredOutput: {
          schema: coachReportSchema,
          instructions: "Return only valid JSON that matches the schema exactly.",
        },
      } as never);
      const usage = (r as unknown as { totalUsage?: { inputTokens?: number; outputTokens?: number }; usage?: { inputTokens?: number; outputTokens?: number }; response?: { modelId?: string } }).totalUsage
        ?? (r as unknown as { usage?: { inputTokens?: number; outputTokens?: number } }).usage;
      const modelId = (r as unknown as { response?: { modelId?: string } }).response?.modelId;
      return {
        ...r,
        inputTokens: usage?.inputTokens,
        outputTokens: usage?.outputTokens,
        model: modelId?.replace(/^[^/]+\//, ""),
      };
    },
  );

  if (result.error || !result.object) {
    throw result.error ?? new Error("Speech coach generation failed.");
  }

  const parsed = coachReportSchema.parse(result.object);
  return {
    ...parsed,
    scorecard: parsed.scorecard ?? [],
    issues: parsed.issues ?? [],
    top_moments: parsed.top_moments ?? [],
    rewrites: parsed.rewrites ?? [],
    drills: parsed.drills ?? [],
    vocabulary_recommendations: parsed.vocabulary_recommendations ?? [],
    pronunciation_drills: parsed.pronunciation_drills ?? [],
  } satisfies CoachReport;
}
