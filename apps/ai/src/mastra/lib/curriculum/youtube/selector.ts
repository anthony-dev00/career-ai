import { isAllowlistedChannel } from "./allowlist";
import type { YTVideoDetail } from "./search";

export interface PickInput {
  candidates: YTVideoDetail[];
  iddMode: boolean;
  grade: number;
  maxDurationMin: number;
}

export interface PickResult {
  picked: YTVideoDetail | null;
  reasons: { videoId: string; rejected?: string; score?: number }[];
}

function gradeBandKeywords(grade: number): string[] {
  if (grade >= 9) return ["high school", "teen", "teenager"];
  if (grade >= 6) return ["middle school", "tween", "ages 11", "ages 12"];
  return ["kid", "elementary", "ages 7", "ages 8", "for kids"];
}

function likeRatio(v: YTVideoDetail): number {
  if (v.viewCount === 0) return 0;
  return v.likeCount / v.viewCount;
}

function yearsSince(iso: string): number {
  return (Date.now() - new Date(iso).getTime()) / (365.25 * 24 * 3600 * 1000);
}

export function selectVideo(input: PickInput): PickResult {
  const reasons: PickResult["reasons"] = [];
  const minSec = input.iddMode ? 120 : 180;
  const maxSec = input.iddMode ? 300 : input.maxDurationMin * 60;

  const filtered = input.candidates.filter((v) => {
    if (!v.embeddable) {
      reasons.push({ videoId: v.videoId, rejected: "not embeddable" });
      return false;
    }
    if (v.contentRating.ytRating) {
      reasons.push({ videoId: v.videoId, rejected: "age-restricted" });
      return false;
    }
    if (!v.hasCaptions) {
      reasons.push({ videoId: v.videoId, rejected: "no captions" });
      return false;
    }
    if (v.durationSec < minSec || v.durationSec > maxSec) {
      reasons.push({
        videoId: v.videoId,
        rejected: `duration ${v.durationSec}s outside [${minSec},${maxSec}]`,
      });
      return false;
    }
    return true;
  });

  if (filtered.length === 0) return { picked: null, reasons };

  const keywords = gradeBandKeywords(input.grade);
  const scored = filtered
    .map((v) => {
      let score = 0;
      if (isAllowlistedChannel(v.channelId)) score += 50;
      if (v.viewCount > 50_000) score += 20;
      // Educational content rarely exceeds 5% like-to-view ratio; 4% reliably
      // signals strong engagement without disqualifying solid videos.
      if (likeRatio(v) > 0.04) score += 10;
      if (yearsSince(v.publishedAt) <= 5) score += 10;
      if (keywords.some((kw) => v.title.toLowerCase().includes(kw))) score += 10;
      reasons.push({ videoId: v.videoId, score });
      return { v, score };
    })
    .sort((a, b) => b.score - a.score);

  return { picked: scored[0].v, reasons };
}
