import crypto from "node:crypto";
import { prisma as defaultPrisma, type PrismaClient } from "@thorneai/db";
import type { YTVideoDetail } from "./search";

export function queryHash(input: { query: string; grade: number; iddMode: boolean }): string {
  return crypto
    .createHash("sha256")
    .update(`${input.query}|${input.grade}|${input.iddMode}`)
    .digest("hex");
}

/**
 * Days a `CurriculumVideoCache` row is considered fresh. After this
 * window we ignore the hit and let the selector re-run, because the
 * underlying YouTube video may have been deleted, geo-blocked, made
 * private, or had embedding disabled since we first cached it — once
 * stale, the cache would otherwise pin every lesson generation for the
 * same query to a known-broken video.
 *
 * 60 days is the middle of the suggested 30–90 range; override with
 * `CURRICULUM_VIDEO_CACHE_TTL_DAYS=` (anything `<= 0` disables the TTL
 * and reverts to the legacy "cache never expires" behavior).
 */
export const DEFAULT_CACHE_TTL_DAYS = 60;

function getCacheTtlMs(): number {
  const raw = Number(process.env.CURRICULUM_VIDEO_CACHE_TTL_DAYS);
  const days = Number.isFinite(raw) ? raw : DEFAULT_CACHE_TTL_DAYS;
  if (days <= 0) return Number.POSITIVE_INFINITY;
  return days * 24 * 60 * 60 * 1000;
}

export async function readCache(
  input: { query: string; grade: number; iddMode: boolean },
  prisma: PrismaClient = defaultPrisma,
) {
  const hash = queryHash(input);
  const row = await prisma.curriculumVideoCache.findUnique({
    where: { queryHash: hash },
  });
  if (!row) return null;

  // Reject stale entries — surface them to the caller as a cache miss
  // so the selector re-validates against the live YouTube API. We don't
  // delete the row here: keeping it around lets `writeCache`'s upsert
  // refresh `pickedAt` if the selector picks the same (still-good)
  // video, and avoids a write op for transient reads.
  const ageMs = Date.now() - row.pickedAt.getTime();
  if (ageMs > getCacheTtlMs()) return null;

  return row;
}

export async function writeCache(
  input: { query: string; grade: number; iddMode: boolean; video: YTVideoDetail },
  prisma: PrismaClient = defaultPrisma,
) {
  const hash = queryHash(input);
  return prisma.curriculumVideoCache.upsert({
    where: { queryHash: hash },
    create: {
      queryHash: hash,
      query: input.query,
      grade: input.grade,
      iddMode: input.iddMode,
      videoId: input.video.videoId,
      title: input.video.title,
      channelId: input.video.channelId,
      channelName: input.video.channelName,
      durationSec: input.video.durationSec,
      hasCaptions: input.video.hasCaptions,
    },
    update: {
      videoId: input.video.videoId,
      title: input.video.title,
      channelId: input.video.channelId,
      channelName: input.video.channelName,
      durationSec: input.video.durationSec,
      hasCaptions: input.video.hasCaptions,
      // Re-stamp `pickedAt` on every successful re-pick. Without this,
      // a row created N days ago would keep the original timestamp
      // forever, so `readCache`'s TTL would expire it again on the
      // next read and force another live YouTube call — defeating the
      // whole point of the cache for stable, still-good videos.
      pickedAt: new Date(),
    },
  });
}
