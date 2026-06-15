import { describe, it, expect } from "vitest";
import { selectVideo } from "../selector";
import type { YTVideoDetail } from "../search";

const baseVid = (over: Partial<YTVideoDetail>): YTVideoDetail => ({
  videoId: "v1",
  channelId: "UCx",
  channelName: "X",
  title: "Resume tips for high school students",
  durationSec: 360,
  hasCaptions: true,
  embeddable: true,
  contentRating: {},
  viewCount: 100000,
  likeCount: 6000,
  publishedAt: "2024-01-01T00:00:00Z",
  ...over,
});

describe("selectVideo", () => {
  it("returns null when no candidates pass hard filters", () => {
    const r = selectVideo({
      candidates: [baseVid({ embeddable: false })],
      iddMode: false,
      grade: 10,
      maxDurationMin: 8,
    });
    expect(r.picked).toBeNull();
    expect(r.reasons[0].rejected).toBe("not embeddable");
  });

  it("rejects videos without captions", () => {
    const r = selectVideo({
      candidates: [baseVid({ hasCaptions: false })],
      iddMode: false,
      grade: 10,
      maxDurationMin: 8,
    });
    expect(r.picked).toBeNull();
    expect(r.reasons[0].rejected).toBe("no captions");
  });

  it("rejects too-short videos for normal mode", () => {
    const r = selectVideo({
      candidates: [baseVid({ durationSec: 120 })],
      iddMode: false,
      grade: 10,
      maxDurationMin: 8,
    });
    expect(r.picked).toBeNull();
  });

  it("accepts 2-min video in IDD mode", () => {
    const r = selectVideo({
      candidates: [baseVid({ durationSec: 130 })],
      iddMode: true,
      grade: 10,
      maxDurationMin: 8,
    });
    expect(r.picked).not.toBeNull();
  });

  it("prefers allowlisted channel over higher view count", () => {
    const allowlisted = baseVid({
      videoId: "a1",
      channelId: "UC4a-Gbdw7vOaccHmFo40b9g",
      viewCount: 5000,
    });
    const popular = baseVid({ videoId: "p1", channelId: "UCnotallowed", viewCount: 5_000_000 });
    const r = selectVideo({
      candidates: [popular, allowlisted],
      iddMode: false,
      grade: 10,
      maxDurationMin: 8,
    });
    expect(r.picked?.videoId).toBe("a1");
  });

  it("prefers higher viewCount when other signals tie", () => {
    const low = baseVid({ videoId: "low", channelId: "UCnotallowed", viewCount: 10_000, likeCount: 100, publishedAt: "2024-01-01T00:00:00Z" });
    const high = baseVid({ videoId: "high", channelId: "UCnotallowed", viewCount: 100_000, likeCount: 1_000, publishedAt: "2024-01-01T00:00:00Z" });
    const r = selectVideo({ candidates: [low, high], iddMode: false, grade: 10, maxDurationMin: 8 });
    expect(r.picked?.videoId).toBe("high");
  });

  it("prefers higher likeRatio when other signals tie", () => {
    const lowLike = baseVid({ videoId: "lowLike", channelId: "UCnotallowed", viewCount: 100_000, likeCount: 1_000 }); // 1% — below threshold
    const highLike = baseVid({ videoId: "highLike", channelId: "UCnotallowed", viewCount: 100_000, likeCount: 5_000 }); // 5% — above 4% threshold
    const r = selectVideo({ candidates: [lowLike, highLike], iddMode: false, grade: 10, maxDurationMin: 8 });
    expect(r.picked?.videoId).toBe("highLike");
  });

  it("prefers recent video when other signals tie", () => {
    const old = baseVid({ videoId: "old", channelId: "UCnotallowed", publishedAt: "2018-01-01T00:00:00Z" });
    const recent = baseVid({ videoId: "recent", channelId: "UCnotallowed", publishedAt: "2024-01-01T00:00:00Z" });
    const r = selectVideo({ candidates: [old, recent], iddMode: false, grade: 10, maxDurationMin: 8 });
    expect(r.picked?.videoId).toBe("recent");
  });

  it("prefers title with grade-band keyword when other signals tie", () => {
    const generic = baseVid({ videoId: "generic", channelId: "UCnotallowed", title: "Resume tips" });
    const targeted = baseVid({ videoId: "targeted", channelId: "UCnotallowed", title: "Resume tips for high school students" });
    const r = selectVideo({ candidates: [generic, targeted], iddMode: false, grade: 10, maxDurationMin: 8 });
    expect(r.picked?.videoId).toBe("targeted");
  });
});
