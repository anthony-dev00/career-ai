import { describe, it, expect, vi, beforeEach } from "vitest";
import { searchList, videosList } from "../search";

beforeEach(() => {
  process.env.YOUTUBE_API_KEY = "test-key";
  vi.restoreAllMocks();
});

describe("searchList", () => {
  it("hits the v3 search endpoint with required params", async () => {
    const mock = vi.fn(
      async (_input: unknown) => new Response(JSON.stringify({ items: [] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", mock);

    await searchList("how to write a resume for a teen");

    const url = mock.mock.calls[0]?.[0] as string;
    expect(url).toContain("safeSearch=strict");
    expect(url).toContain("videoEmbeddable=true");
    expect(url).toContain("videoDuration=any");
    expect(url).toContain("regionCode=US");
    expect(url).toContain("q=how+to+write+a+resume+for+a+teen");
  });
});

describe("videosList", () => {
  it("parses ISO-8601 durations correctly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              items: [
                {
                  id: "abc123",
                  contentDetails: { duration: "PT5M30S", caption: "true" },
                  status: { embeddable: true },
                  statistics: { viewCount: "100000", likeCount: "5000" },
                  snippet: {
                    publishedAt: "2024-01-01T00:00:00Z",
                    channelId: "UCx",
                    channelTitle: "X",
                    title: "T",
                  },
                },
              ],
            }),
            { status: 200 },
          ),
      ),
    );
    const out = await videosList(["abc123"]);
    expect(out[0].durationSec).toBe(330);
    expect(out[0].hasCaptions).toBe(true);
    expect(out[0].embeddable).toBe(true);
  });

  it("returns empty when given no ids", async () => {
    expect(await videosList([])).toEqual([]);
  });
});
