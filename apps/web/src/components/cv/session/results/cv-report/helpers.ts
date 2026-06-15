import {
  type CVAnalysisBundle,
  type FieldValue,
  type RecommendationItem,
} from "@/types/cv";
import { SECTION_META, SECTION_ORDER, type SectionKey } from "./types";

export type Category = "strong" | "watch" | "focus" | "none";

export function categoryFromScore(score: number | null): Category {
  if (score === null) return "none";
  if (score >= 70) return "strong";
  if (score >= 45) return "watch";
  return "focus";
}

export function toneHex(cat: Category): string {
  switch (cat) {
    case "strong":
      return "#0B7B3E";
    case "watch":
      return "#CF4A00";
    case "focus":
      return "#C7000A";
    default:
      return "#C7CDD1";
  }
}

export function tremorColor(
  cat: Category,
): "emerald" | "amber" | "rose" | "gray" {
  switch (cat) {
    case "strong":
      return "emerald";
    case "watch":
      return "amber";
    case "focus":
      return "rose";
    default:
      return "gray";
  }
}

export function formatDate(input: string): string {
  const date = new Date(input);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function pctText(n: number | null | undefined): string {
  return typeof n === "number" ? `${Math.round(n * 100)}%` : "—";
}

export function priorityWeight(p: RecommendationItem["priority"]): number {
  switch (p) {
    case "critical":
      return 0;
    case "high":
      return 1;
    case "medium":
      return 2;
    case "low":
      return 3;
    default:
      return 4;
  }
}

export function effortBucket(
  rec: RecommendationItem,
): "quick" | "moderate" | "deep" {
  switch (rec.effort) {
    case "low":
      return "quick";
    case "high":
      return "deep";
    default:
      return "moderate";
  }
}

export function fieldStr(fv: FieldValue | null | undefined): string | null {
  if (!fv) return null;
  return fv.recommended ?? fv.original ?? null;
}

export function emojiForReaction(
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

export function sectionScoreOf(
  bundle: CVAnalysisBundle | undefined,
  key: SectionKey,
): number | null {
  const node = bundle?.[key] as
    | {
        clarity_score?: number | null;
        role_target_alignment?: number | null;
        specificity_score?: number | null;
        formatting_score?: number | null;
        completeness_score?: number | null;
        relevance_score?: number | null;
        purpose_clarity_score?: number | null;
      }
    | null;
  if (!node) return null;
  const candidates = [
    node.clarity_score,
    node.role_target_alignment,
    node.specificity_score,
    node.formatting_score,
    node.completeness_score,
    node.relevance_score,
    node.purpose_clarity_score,
  ];
  const v = candidates.find((s): s is number => typeof s === "number");
  return typeof v === "number" ? Math.round(v * 100) : null;
}

export type RecRow = RecommendationItem & {
  section: SectionKey;
  sectionLabel: string;
};

export function gatherRecs(bundle: CVAnalysisBundle | undefined): RecRow[] {
  if (!bundle) return [];
  const rows: RecRow[] = [];
  for (const key of SECTION_ORDER) {
    const node = bundle[key] as
      | { recommendations?: RecommendationItem[] }
      | null;
    if (!node?.recommendations) continue;
    for (const rec of node.recommendations) {
      rows.push({
        ...rec,
        section: key,
        sectionLabel: SECTION_META[key].label,
      });
    }
  }
  return rows;
}

export function gatherAtsFlags(
  bundle: CVAnalysisBundle | undefined,
): Array<{ section: SectionKey; sectionLabel: string; flag: string }> {
  if (!bundle) return [];
  const rows: Array<{
    section: SectionKey;
    sectionLabel: string;
    flag: string;
  }> = [];
  for (const key of SECTION_ORDER) {
    const node = bundle[key] as { ats_flags?: string[] } | null;
    if (!node?.ats_flags) continue;
    for (const flag of node.ats_flags) {
      if (typeof flag === "string" && flag.trim().length > 0) {
        rows.push({
          section: key,
          sectionLabel: SECTION_META[key].label,
          flag: flag.trim(),
        });
      }
    }
  }
  return rows;
}

export function priorityClass(p: RecommendationItem["priority"]): string {
  switch (p) {
    case "critical":
    case "high":
      return "bg-[#FCE4E5] text-[#A8323F]";
    case "medium":
      return "bg-[#FBF4E5] text-[#7A5A18]";
    case "low":
      return "bg-[#E0EBF5] text-[#0770A3]";
    default:
      return "bg-[#EDEEF0] text-[#6B7780]";
  }
}

/**
 * One-sentence plain-English summary of a section, derived from its score,
 * rec count, and flag count. Used as the accordion header sub-line so kids
 * can decide whether to drill into the section without expanding it.
 */
export function summarizeSection(
  bundle: CVAnalysisBundle | undefined,
  key: SectionKey,
): string {
  if (!bundle || !bundle[key]) return "Not detected in this CV.";
  const score = sectionScoreOf(bundle, key);
  const node = bundle[key] as
    | { recommendations?: RecommendationItem[]; ats_flags?: string[] }
    | null;
  const recs = node?.recommendations?.length ?? 0;
  const flags = node?.ats_flags?.length ?? 0;
  const scorePart =
    score === null
      ? "No score yet"
      : score >= 70
        ? "Mostly clean"
        : score >= 45
          ? "Some work needed"
          : "Needs attention";
  const issuesPart =
    flags > 0 && recs > 0
      ? `${recs} edit${recs === 1 ? "" : "s"} · ${flags} snag${flags === 1 ? "" : "s"}`
      : flags > 0
        ? `${flags} snag${flags === 1 ? "" : "s"}`
        : recs > 0
          ? `${recs} edit${recs === 1 ? "" : "s"}`
          : "no issues found";
  return `${scorePart} — ${issuesPart}.`;
}
