import crypto from "node:crypto";
import type { YTVideoDetail } from "./search";

export interface VideoEmbedReplacement {
  /** Full markdown that replaces the directive line. Includes the media_embed
   *  HTML comment (consumed by postprocess-plate-nodes via the same marker
   *  mechanism as activity-step / tool-launch) AND the paired
   *  :::activity-step block for the reflection.
   */
  markdown: string;
  /** Stable id propagated into the Plate media_embed node post-conversion. */
  plateNodeId: string;
}

/**
 * Build a markdown replacement that, when run through
 * `convertMarkdownToPlateJson`, yields:
 *   1. A `media_embed` Plate node (carries video metadata + plateNodeId)
 *   2. A paired `activity-step` Plate node containing a reflection prompt
 *
 * The caller (Task 12 workflow) substitutes the directive line emitted by
 * the lesson generator with `markdown` and re-runs the convert pipeline.
 */
export function buildVideoReplacement(args: {
  video: YTVideoDetail;
  reflection: string;
  reflectionStepNumber: number;
}): VideoEmbedReplacement {
  const plateNodeId = `mb_${crypto.randomBytes(8).toString("hex")}`;
  const minutes = Math.max(1, Math.round(args.video.durationSec / 60));
  // Reflection-step duration is clamped to [3, 5] minutes regardless of
  // video length so a 30s clip doesn't yield a 0- or 1-minute reflection
  // and a 20-minute clip doesn't blow out the lesson budget.
  const reflectionDuration = Math.max(3, Math.min(5, minutes - 2));

  const markerComment = serializeMediaEmbedMarker({
    nodeId: plateNodeId,
    videoId: args.video.videoId,
    durationSec: String(args.video.durationSec),
    title: args.video.title,
    channelId: args.video.channelId,
    channelName: args.video.channelName,
    reflection: args.reflection,
  });

  const md =
    `${markerComment}\n\n` +
    `:::activity-step{step=${args.reflectionStepNumber} title="Reflect on the video" duration=${reflectionDuration} widget="journal"}\n` +
    `${args.reflection}\n` +
    `:::`;
  return { markdown: md, plateNodeId };
}

/** Attributes accepted by the MEDIA_EMBED marker. Keys here MUST match the
 *  `KNOWN_KEYS` allowlist in `postprocess-plate-nodes.ts → parseMediaEmbedAttrs`
 *  or the parser will silently drop them. */
export const MEDIA_EMBED_KEYS = [
  "nodeId",
  "videoId",
  "durationSec",
  "title",
  "channelId",
  "channelName",
  "reflection",
] as const;
export type MediaEmbedKey = (typeof MEDIA_EMBED_KEYS)[number];

/**
 * Serialize a `MEDIA_EMBED` HTML-comment marker from a typed attribute
 * object. Centralising the format here eliminates two classes of bug
 * the previous template-string version was prone to:
 *
 * - Quote / `-->` corruption inside attribute values (handled by
 *   `escapeAttr` below — the only place that knows the escape rules).
 * - Unknown attribute names silently appearing in the marker and then
 *   being dropped by the downstream parser (the typed key set keeps the
 *   producer and consumer in lockstep).
 *
 * The serialized form is `<!-- MEDIA_EMBED: k="v" k="v" ... -->`.
 */
export function serializeMediaEmbedMarker(
  attrs: Record<MediaEmbedKey, string>,
): string {
  const parts = MEDIA_EMBED_KEYS.map(
    (key) => `${key}="${escapeAttr(attrs[key] ?? "")}"`,
  );
  return `<!-- MEDIA_EMBED: ${parts.join(" ")} -->`;
}

/**
 * Escape an attribute value for the `MEDIA_EMBED` HTML-comment marker.
 *
 * Two kinds of corruption to prevent:
 *
 * 1. Embedded `"` would break the value's `[^"]*` parser — replaced with
 *    `&quot;` (the postprocess attr parser decodes it back).
 * 2. Embedded `-->` would terminate the surrounding HTML comment early,
 *    so the postprocess regex sees a half-marker plus garbage. YouTube
 *    titles can contain `-->` (e.g. "How to write a CV --> get hired");
 *    replace the `>` with `&gt;` so the literal `-->` can't appear in
 *    the comment body. The postprocess attr parser decodes `&gt;` back.
 */
function escapeAttr(s: string): string {
  return s
    .replace(/"/g, "&quot;")
    .replace(/-->/g, "--&gt;");
}
