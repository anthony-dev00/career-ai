import type { ScorecardItem } from "@/types/speech-analysis";

export type SpeechDimensionGroupKey =
  | "delivery"
  | "language"
  | "structure"
  | "presence"
  | "environment"
  | "other";

interface SpeechDimensionGroupMeta {
  label: string;
  description: string;
  order: number;
}

interface CanonicalDimensionMeta {
  label: string;
  groupKey: SpeechDimensionGroupKey;
  order: number;
}

export interface SpeechDimensionLabelClassification {
  rawLabel: string;
  normalizedLabel: string;
  canonicalLabel: string;
  groupKey: SpeechDimensionGroupKey;
  groupLabel: string;
  groupDescription: string;
}

export interface SpeechDimensionCountGroupItem {
  type: string;
  count: number;
  percentage: number;
  color: string;
  rawLabels: string[];
}

export interface SpeechDimensionCountGroup {
  key: SpeechDimensionGroupKey;
  label: string;
  description: string;
  total: number;
  items: SpeechDimensionCountGroupItem[];
}

export interface SpeechScoreGroupItem {
  name: string;
  score: number;
  count: number;
  rawNames: string[];
}

export interface SpeechScoreGroup {
  key: SpeechDimensionGroupKey;
  label: string;
  description: string;
  average: number;
  items: SpeechScoreGroupItem[];
}

const GROUP_META: Record<SpeechDimensionGroupKey, SpeechDimensionGroupMeta> = {
  delivery: {
    label: "Delivery & fluency",
    description: "Pace, pauses, fillers, and articulation.",
    order: 0,
  },
  language: {
    label: "Clarity & language",
    description: "Clarity, wording, grammar, and terminology.",
    order: 1,
  },
  structure: {
    label: "Structure & messaging",
    description: "Flow, transitions, openings, closings, and impact.",
    order: 2,
  },
  presence: {
    label: "Voice & presence",
    description: "Confidence, volume, energy, and vocal variety.",
    order: 3,
  },
  environment: {
    label: "Recording setup",
    description: "Environment and capture quality signals.",
    order: 4,
  },
  other: {
    label: "Other signals",
    description: "Unclassified coaching signals.",
    order: 5,
  },
};

const CANONICAL_META: Record<string, CanonicalDimensionMeta> = {
  pace: { label: "Pace", groupKey: "delivery", order: 0 },
  pausesPhrasing: {
    label: "Pauses & phrasing",
    groupKey: "delivery",
    order: 1,
  },
  fillerControl: {
    label: "Filler control",
    groupKey: "delivery",
    order: 2,
  },
  articulation: { label: "Articulation", groupKey: "delivery", order: 3 },
  clarity: { label: "Clarity", groupKey: "language", order: 0 },
  wordingPrecision: {
    label: "Wording & precision",
    groupKey: "language",
    order: 1,
  },
  terminology: { label: "Terminology", groupKey: "language", order: 2 },
  structureFlow: {
    label: "Structure & flow",
    groupKey: "structure",
    order: 0,
  },
  openingClosing: {
    label: "Opening & closing",
    groupKey: "structure",
    order: 1,
  },
  impact: { label: "Impact", groupKey: "structure", order: 2 },
  confidenceEnergy: {
    label: "Confidence & energy",
    groupKey: "presence",
    order: 0,
  },
  volume: { label: "Volume", groupKey: "presence", order: 1 },
  vocalVariety: {
    label: "Vocal variety",
    groupKey: "presence",
    order: 2,
  },
  environment: {
    label: "Recording environment",
    groupKey: "environment",
    order: 0,
  },
};

const GROUP_PALETTES: Record<SpeechDimensionGroupKey, string[]> = {
  delivery: ["#0f766e", "#14b8a6", "#2dd4bf", "#5eead4"],
  language: ["#2563eb", "#3b82f6", "#60a5fa", "#93c5fd"],
  structure: ["#7c3aed", "#8b5cf6", "#a78bfa", "#c4b5fd"],
  presence: ["#f59e0b", "#f97316", "#fb7185", "#fdba74"],
  environment: ["#475569", "#64748b", "#94a3b8", "#cbd5e1"],
  other: ["#6b7280", "#9ca3af", "#d1d5db", "#e5e7eb"],
};

const PACE_TERMS = [
  "pace",
  "speed",
  "wpm",
  "rushed",
  "rush",
  "slow",
  "timing",
  "cadence",
];
const PAUSE_TERMS = [
  "pause",
  "pauses",
  "phrasing",
  "phrase",
  "breath",
  "breathing",
  "breaths",
];
const FILLER_TERMS = [
  "filler",
  "fillers",
  "disfluency",
  "repetition",
  "repetitions",
  "false starts",
  "restart",
  "hesitation",
  "hesitations",
];
const ARTICULATION_TERMS = [
  "articulation",
  "pronunciation",
  "enunciation",
  "diction",
];
const TERMINOLOGY_TERMS = [
  "terminology",
  "vocabulary",
  "technical terminology",
  "jargon",
];
const WORDING_TERMS = [
  "word choice",
  "word order",
  "grammar",
  "sentence",
  "sentences",
  "completion",
  "precision",
  "wording",
];
const CLARITY_TERMS = ["clarity", "clear", "understanding", "understandability"];
const STRUCTURE_TERMS = [
  "structure",
  "transition",
  "transitions",
  "sequencing",
  "sequence",
  "organization",
  "organizing",
  "flow",
];
const OPENING_CLOSING_TERMS = [
  "opening",
  "closing",
  "opener",
  "closer",
  "conclusion",
  "intro",
  "introduction",
];
const IMPACT_TERMS = [
  "impact",
  "message",
  "messaging",
  "takeaway",
  "cta",
  "call to action",
];
const CONFIDENCE_TERMS = [
  "confidence",
  "confident",
  "energy",
  "presence",
];
const VOLUME_TERMS = ["loudness", "volume", "projection", "project"];
const VOCAL_VARIETY_TERMS = [
  "variety",
  "vocal",
  "pitch",
  "tone",
  "emphasis",
  "intonation",
  "resonance",
];
const ENVIRONMENT_TERMS = [
  "environment",
  "noise",
  "background",
  "echo",
  "room",
  "microphone",
  "mic",
  "recording",
  "audio quality",
];

export function classifySpeechDimensionLabel(
  rawLabel: string
): SpeechDimensionLabelClassification {
  const normalizedLabel = normalizeLabel(rawLabel);
  const canonicalKey = resolveCanonicalKey(normalizedLabel);
  const canonical =
    canonicalKey in CANONICAL_META
      ? CANONICAL_META[canonicalKey]
      : undefined;
  const groupKey = canonical?.groupKey ?? "other";
  const group = GROUP_META[groupKey];

  return {
    rawLabel,
    normalizedLabel,
    canonicalLabel: canonical?.label ?? titleCase(normalizedLabel || rawLabel || "Other"),
    groupKey,
    groupLabel: group.label,
    groupDescription: group.description,
  };
}

export function canonicalizeSpeechDimensionLabel(rawLabel: string): string {
  return classifySpeechDimensionLabel(rawLabel).canonicalLabel;
}

export function groupSpeechDimensionCounts(
  items: Array<{ label: string; count: number }>
): SpeechDimensionCountGroup[] {
  const groups = new Map<
    SpeechDimensionGroupKey,
    {
      total: number;
      items: Map<
        string,
        {
          count: number;
          rawLabels: Set<string>;
        }
      >;
    }
  >();

  items.forEach((item) => {
    if (!item.label || item.count <= 0) return;

    const classification = classifySpeechDimensionLabel(item.label);
    const group = groups.get(classification.groupKey) ?? {
      total: 0,
      items: new Map(),
    };
    group.total += item.count;

    const existing = group.items.get(classification.canonicalLabel) ?? {
      count: 0,
      rawLabels: new Set<string>(),
    };
    existing.count += item.count;
    existing.rawLabels.add(item.label);
    group.items.set(classification.canonicalLabel, existing);
    groups.set(classification.groupKey, group);
  });

  return Array.from(groups.entries())
    .sort(([leftKey], [rightKey]) => {
      return GROUP_META[leftKey].order - GROUP_META[rightKey].order;
    })
    .map(([groupKey, group]) => {
      const palette = GROUP_PALETTES[groupKey];
      const items = Array.from(group.items.entries())
        .sort(([leftLabel, left], [rightLabel, right]) => {
          if (right.count !== left.count) return right.count - left.count;
          return getCanonicalOrder(leftLabel) - getCanonicalOrder(rightLabel);
        })
        .map(([label, stats], index) => ({
          type: label,
          count: stats.count,
          percentage: Math.round((stats.count / group.total) * 100),
          color: palette[index % palette.length],
          rawLabels: Array.from(stats.rawLabels).sort(),
        }));

      return {
        key: groupKey,
        label: GROUP_META[groupKey].label,
        description: GROUP_META[groupKey].description,
        total: group.total,
        items,
      };
    });
}

export function groupSpeechScorecardItems(
  scorecard: ScorecardItem[]
): SpeechScoreGroup[] {
  const groups = new Map<
    SpeechDimensionGroupKey,
    {
      totalScore: number;
      itemCount: number;
      items: Map<
        string,
        {
          totalScore: number;
          count: number;
          rawNames: Set<string>;
        }
      >;
    }
  >();

  scorecard.forEach((item) => {
    if (typeof item.score !== "number" || Number.isNaN(item.score)) return;

    const classification = classifySpeechDimensionLabel(item.name);
    const group = groups.get(classification.groupKey) ?? {
      totalScore: 0,
      itemCount: 0,
      items: new Map(),
    };
    group.totalScore += item.score;
    group.itemCount += 1;

    const existing = group.items.get(classification.canonicalLabel) ?? {
      totalScore: 0,
      count: 0,
      rawNames: new Set<string>(),
    };
    existing.totalScore += item.score;
    existing.count += 1;
    existing.rawNames.add(item.name);
    group.items.set(classification.canonicalLabel, existing);
    groups.set(classification.groupKey, group);
  });

  return Array.from(groups.entries())
    .sort(([leftKey], [rightKey]) => {
      return GROUP_META[leftKey].order - GROUP_META[rightKey].order;
    })
    .map(([groupKey, group]) => ({
      key: groupKey,
      label: GROUP_META[groupKey].label,
      description: GROUP_META[groupKey].description,
      average: Math.round(group.totalScore / group.itemCount),
      items: Array.from(group.items.entries())
        .sort(([leftLabel], [rightLabel]) => {
          return getCanonicalOrder(leftLabel) - getCanonicalOrder(rightLabel);
        })
        .map(([label, stats]) => ({
          name: label,
          score: clampScore(stats.totalScore / stats.count),
          count: stats.count,
          rawNames: Array.from(stats.rawNames).sort(),
        })),
    }));
}

function resolveCanonicalKey(normalizedLabel: string): string {
  if (!normalizedLabel) return "other";

  if (matches(normalizedLabel, ENVIRONMENT_TERMS)) return "environment";
  if (matches(normalizedLabel, OPENING_CLOSING_TERMS)) return "openingClosing";
  if (matches(normalizedLabel, STRUCTURE_TERMS)) return "structureFlow";
  if (matches(normalizedLabel, IMPACT_TERMS)) return "impact";
  if (matches(normalizedLabel, PACE_TERMS)) return "pace";
  if (matches(normalizedLabel, PAUSE_TERMS)) return "pausesPhrasing";
  if (matches(normalizedLabel, FILLER_TERMS)) return "fillerControl";
  if (matches(normalizedLabel, ARTICULATION_TERMS)) return "articulation";
  if (matches(normalizedLabel, TERMINOLOGY_TERMS)) return "terminology";
  if (matches(normalizedLabel, WORDING_TERMS)) return "wordingPrecision";
  if (matches(normalizedLabel, CLARITY_TERMS)) return "clarity";
  if (matches(normalizedLabel, CONFIDENCE_TERMS)) return "confidenceEnergy";
  if (matches(normalizedLabel, VOLUME_TERMS)) return "volume";
  if (matches(normalizedLabel, VOCAL_VARIETY_TERMS)) return "vocalVariety";

  return "other";
}

function matches(normalizedLabel: string, candidates: string[]) {
  return candidates.some((candidate) => normalizedLabel.includes(candidate));
}

function normalizeLabel(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleCase(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getCanonicalOrder(label: string) {
  const match = Object.values(CANONICAL_META).find((item) => item.label === label);
  return match?.order ?? 999;
}

function clampScore(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}
