import { describe, it, expect, vi } from "vitest";
import { queryHash, readCache, writeCache } from "../cache";
import type { YTVideoDetail } from "../search";

describe("queryHash", () => {
  it("is deterministic", () => {
    const a = queryHash({ query: "x", grade: 10, iddMode: false });
    const b = queryHash({ query: "x", grade: 10, iddMode: false });
    expect(a).toBe(b);
  });

  it("differs across different inputs", () => {
    expect(queryHash({ query: "x", grade: 10, iddMode: false })).not.toBe(
      queryHash({ query: "x", grade: 10, iddMode: true }),
    );
    expect(queryHash({ query: "x", grade: 10, iddMode: false })).not.toBe(
      queryHash({ query: "y", grade: 10, iddMode: false }),
    );
    expect(queryHash({ query: "x", grade: 10, iddMode: false })).not.toBe(
      queryHash({ query: "x", grade: 11, iddMode: false }),
    );
  });
});

const mockVideo: YTVideoDetail = {
  videoId: "abc",
  title: "T",
  channelId: "UCx",
  channelName: "X",
  durationSec: 360,
  hasCaptions: true,
  embeddable: true,
  contentRating: {},
  viewCount: 100,
  likeCount: 10,
  publishedAt: "2024-01-01T00:00:00Z",
};

describe("readCache", () => {
  it("delegates to prisma.curriculumVideoCache.findUnique with the hash", async () => {
    const findUnique = vi.fn(async () => null);
    const fakePrisma = { curriculumVideoCache: { findUnique } } as never;
    await readCache({ query: "x", grade: 10, iddMode: false }, fakePrisma);
    expect(findUnique).toHaveBeenCalledWith({
      where: { queryHash: queryHash({ query: "x", grade: 10, iddMode: false }) },
    });
  });

  it("returns fresh rows as-is", async () => {
    const fresh = {
      queryHash: "h",
      videoId: "abc",
      pickedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), // 1 day ago
    };
    const findUnique = vi.fn(async () => fresh);
    const fakePrisma = { curriculumVideoCache: { findUnique } } as never;
    const got = await readCache(
      { query: "x", grade: 10, iddMode: false },
      fakePrisma,
    );
    expect(got).toBe(fresh);
  });

  it("treats rows older than the TTL as a cache miss", async () => {
    const stale = {
      queryHash: "h",
      videoId: "old",
      // Default TTL is 60d — 120 days ago is well past it.
      pickedAt: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000),
    };
    const findUnique = vi.fn(async () => stale);
    const fakePrisma = { curriculumVideoCache: { findUnique } } as never;
    const got = await readCache(
      { query: "x", grade: 10, iddMode: false },
      fakePrisma,
    );
    expect(got).toBeNull();
  });

  it("disables TTL when CURRICULUM_VIDEO_CACHE_TTL_DAYS<=0", async () => {
    const stale = {
      queryHash: "h",
      videoId: "ancient",
      pickedAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
    };
    const findUnique = vi.fn(async () => stale);
    const fakePrisma = { curriculumVideoCache: { findUnique } } as never;
    const prev = process.env.CURRICULUM_VIDEO_CACHE_TTL_DAYS;
    process.env.CURRICULUM_VIDEO_CACHE_TTL_DAYS = "0";
    try {
      const got = await readCache(
        { query: "x", grade: 10, iddMode: false },
        fakePrisma,
      );
      expect(got).toBe(stale);
    } finally {
      if (prev === undefined) {
        delete process.env.CURRICULUM_VIDEO_CACHE_TTL_DAYS;
      } else {
        process.env.CURRICULUM_VIDEO_CACHE_TTL_DAYS = prev;
      }
    }
  });
});

describe("writeCache", () => {
  it("upserts with all video fields", async () => {
    const upsert = vi.fn(async (args: unknown) => args);
    const fakePrisma = { curriculumVideoCache: { upsert } } as never;
    await writeCache(
      { query: "x", grade: 10, iddMode: false, video: mockVideo },
      fakePrisma,
    );
    const args = upsert.mock.calls[0][0] as {
      where: { queryHash: string };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    };
    expect(args.where.queryHash).toBe(
      queryHash({ query: "x", grade: 10, iddMode: false }),
    );
    expect(args.create.videoId).toBe("abc");
    expect(args.create.hasCaptions).toBe(true);
    expect(args.create.query).toBe("x");
    expect(args.create.grade).toBe(10);
    expect(args.create.iddMode).toBe(false);
    expect(args.create.title).toBe("T");
    expect(args.create.channelId).toBe("UCx");
    expect(args.create.channelName).toBe("X");
    expect(args.create.durationSec).toBe(360);
    expect(args.update.videoId).toBe("abc");
    expect(args.update.hasCaptions).toBe(true);
  });
});
