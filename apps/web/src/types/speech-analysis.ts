// Comprehensive TypeScript types for speech analysis data

export interface VadSegment {
  start: number;
  end: number;
  duration: number;
}

export interface Functional {
  name: string;
  value: number;
}

export interface Loudness {
  lufs_integrated: number;
  lufs_short_term_mean?: number | null;
  loudness_range?: number | null;
  sample_rate: number;
}

export interface OpenSmileSummary {
  duration_s: number;
  rms_mean: number;
  rms_std: number;
  pitch_semitone_mean: number;
  pitch_semitone_range: number;
  voiced_ratio: number;
  loudness_mean?: number | null;
  loudness_std?: number | null;
  spectral_flux_mean: number;
  spectral_flux_std: number;
  clipping_ratio: number;
  jitter_local?: number | null;
  shimmer_local?: number | null;
  hnr?: number | null;
  functionals: Functional[];
}

export interface LibrosaSummary {
  duration_s: number;
  rms_mean: number;
  rms_std: number;
  pitch_semitone_mean: number;
  pitch_semitone_range: number;
  voiced_ratio: number;
  loudness_mean?: number | null;
  loudness_std?: number | null;
  spectral_flux_mean: number;
  spectral_flux_std?: number | null;
  clipping_ratio: number;
  jitter_local?: number | null;
  shimmer_local?: number | null;
  hnr?: number | null;
  functionals: Functional[];
}

export interface Parselmouth {
  sample_rate: number;
  jitter_local?: number | null;
  shimmer_local?: number | null;
  hnr_db?: number | null;
  voiced_frame_ratio?: number | null;
  f1_mean_hz?: number | null;
  f1_std_hz?: number | null;
  f2_mean_hz?: number | null;
  f2_std_hz?: number | null;
  f3_mean_hz?: number | null;
  f3_std_hz?: number | null;
  /** Mean pitch in semitones from 27.5 Hz, voiced frames only. Fallback for
   *  openSMILE's `pitch_semitone_mean` when eGeMAPS is unavailable / empty. */
  pitch_semitone_mean?: number | null;
  /** P95–P5 spread of F0 in semitones from 27.5 Hz. Fallback for openSMILE's
   *  `pitch_semitone_range`. */
  pitch_semitone_range?: number | null;
}

export interface FillerOccurrence {
  start: number;
  end: number;
  word: string;
  confidence: number;
}

export interface FillerBurst {
  start: number;
  end: number;
  count: number;
}

export interface FillersLLM {
  total_count: number;
  rate_per_min: number;
  occurrences: FillerOccurrence[];
  bursts: FillerBurst[];
}

export interface Transition {
  at: number;
  note: string;
}

export interface Structure {
  opening_summary: string;
  transitions: Transition[];
  ending_summary: string;
  overall_structure: string;
  filler_commentary: string;
}

export interface ScorecardItem {
  name: string;
  score: number;
  rationale: string;
}

export interface Issue {
  dimension: string;
  what_happened: string;
  when: string;
  why_it_matters: string;
  how_to_fix: string;
  drill: string;
  severity: "high" | "medium" | "low";
}

export interface TopMoment {
  start: number;
  end: number;
  note: string;
}

export interface Rewrite {
  start: number;
  end: number;
  original: string;
  improved: string;
}

export interface Targets {
  pace_wpm: number;
  filler_rate_per_min: number;
  loudness_lufs: number;
}

export interface VocabularyRecommendation {
  original: string;
  suggested: string;
  reason: string;
}

export interface PronunciationDrill {
  word: string;
  ipa: string;
  practice_phrases: string[];
  tip: string;
}

export interface SlideFeedback {
  slide_number: number;
  coverage_note: string;
  pacing_note: string;
}

export interface FinalResult {
  summary: string;
  scorecard: ScorecardItem[];
  issues: Issue[];
  top_moments: TopMoment[];
  rewrites: Rewrite[];
  drills: string[];
  targets: Targets;
  vocabulary_recommendations?: VocabularyRecommendation[];
  pronunciation_drills?: PronunciationDrill[];
  slide_coverage_score?: number | null;
  slide_feedback?: SlideFeedback[] | null;
}

export interface AnalysisResult {
  parselmouth?: Parselmouth;
  vad_segments?: VadSegment[];
  loudness?: Loudness;
  opensmile_summary?: OpenSmileSummary;
  librosa_summary?: LibrosaSummary;
  wpm?: number;
  filler_bursts?: FillerBurst[];
  long_pauses?: VadSegment[];
  opensmile?: OpenSmileSummary;
  librosa?: LibrosaSummary;
  vad?: VadSegment[];
  fillers_llm?: FillersLLM;
  structure?: Structure;
}

export interface SpeechAnalysisEvent {
  event_type:
    | "progress"
    | "section_complete"
    | "final_result"
    | "error"
    | "cancelled";
  data: {
    stage?: string;
    message?: string;
    progress?: number;
    completed_section?: string;
    completed_sections?: string[];
    total_sections?: number;
    completed_count?: number;
    failed_sections?: string[];
    result?: AnalysisResult | FinalResult;
    overall_score?: number;
    error?: string;
    reason?: string;
  };
  timestamp: string;
  job_id?: string;
}

// Extended types for UI components
export interface TranscriptWord {
  word: string;
  confidence: number;
  start: number;
  end: number;
  speaker?: string;
  is_final?: boolean;
}

export interface HistoryEntry {
  id: string;
  sessionId: string;
  timestamp: string;
  filename: string;
  started?: boolean;
  duration?: number;
  finalResult?: FinalResult;
  analysisResult?: AnalysisResult;
  overallScore?: number;
  audioFormat?: string | null;
  audioSize?: number | null;
  sampleRate?: number | null;
  jobRole?: string | null;
  cluster?: string | null;
  transcriptVersions?: TranscriptVersionSummary[];
}

export interface TranscriptVersionSummary {
  version: number;
  isFinal: boolean;
  createdAt: string;
}

// Data bundle used by client-side reporting components
export type SpeechAnalysisPayload = Partial<AnalysisResult> &
  Partial<FinalResult> & {
    result?: FinalResult;
    analysisResult?: AnalysisResult;
  };

// Chart data types
export interface ChartDataPoint {
  name: string;
  value: number;
  color?: string;
}

export interface TimeSeriesPoint {
  timestamp: number;
  value: number;
  label?: string;
}

// Confidence level mapping
export type ConfidenceLevel = "high" | "medium" | "low" | "very-low";

export interface ConfidenceMapping {
  level: ConfidenceLevel;
  emoji: string;
  threshold: number;
  color: string;
}

export type SpeechSessionCreatePayload = {
  session_id?: string;
  token?: string;
  expires_at?: string;
  message?: string;
  detail?: string;
};
