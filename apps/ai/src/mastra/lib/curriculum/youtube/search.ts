const BASE = "https://www.googleapis.com/youtube/v3";

function apiKey(): string {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("YOUTUBE_API_KEY env var is not set.");
  return key;
}

export interface YTSearchItem {
  videoId: string;
  channelId: string;
  channelName: string;
  title: string;
  publishedAt: string;
  description: string;
}

export interface YTVideoDetail {
  videoId: string;
  durationSec: number;
  hasCaptions: boolean;
  embeddable: boolean;
  contentRating: Record<string, string>;
  viewCount: number;
  likeCount: number;
  publishedAt: string;
  channelId: string;
  channelName: string;
  title: string;
}

export async function searchList(
  query: string,
  opts: { regionCode?: string; relevanceLanguage?: string; maxResults?: number } = {},
): Promise<YTSearchItem[]> {
  const params = new URLSearchParams({
    key: apiKey(),
    part: "snippet",
    type: "video",
    safeSearch: "strict",
    videoEmbeddable: "true",
    videoDuration: "any",
    maxResults: String(opts.maxResults ?? 25),
    regionCode: opts.regionCode ?? "US",
    relevanceLanguage: opts.relevanceLanguage ?? "en",
    q: query,
  });
  const res = await fetch(`${BASE}/search?${params.toString()}`);
  if (!res.ok) throw new Error(`YouTube search failed ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as {
    items: {
      id: { videoId: string };
      snippet: {
        channelId: string;
        channelTitle: string;
        title: string;
        publishedAt: string;
        description: string;
      };
    }[];
  };
  return json.items.map((it) => ({
    videoId: it.id.videoId,
    channelId: it.snippet.channelId,
    channelName: it.snippet.channelTitle,
    title: it.snippet.title,
    publishedAt: it.snippet.publishedAt,
    description: it.snippet.description,
  }));
}

function parseISODuration(iso: string): number {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso);
  if (!m) return 0;
  const h = parseInt(m[1] ?? "0", 10);
  const min = parseInt(m[2] ?? "0", 10);
  const s = parseInt(m[3] ?? "0", 10);
  return h * 3600 + min * 60 + s;
}

export async function videosList(ids: string[]): Promise<YTVideoDetail[]> {
  if (ids.length === 0) return [];
  const params = new URLSearchParams({
    key: apiKey(),
    part: "contentDetails,statistics,status,snippet",
    id: ids.join(","),
  });
  const res = await fetch(`${BASE}/videos?${params.toString()}`);
  if (!res.ok) throw new Error(`YouTube videos.list failed ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as {
    items: {
      id: string;
      contentDetails: { duration: string; caption: string; contentRating?: Record<string, string> };
      status: { embeddable: boolean };
      statistics: { viewCount?: string; likeCount?: string };
      snippet: { publishedAt: string; channelId: string; channelTitle: string; title: string };
    }[];
  };
  return json.items.map((v) => ({
    videoId: v.id,
    durationSec: parseISODuration(v.contentDetails.duration),
    hasCaptions: v.contentDetails.caption === "true",
    embeddable: v.status.embeddable,
    contentRating: v.contentDetails.contentRating ?? {},
    viewCount: parseInt(v.statistics.viewCount ?? "0", 10),
    likeCount: parseInt(v.statistics.likeCount ?? "0", 10),
    publishedAt: v.snippet.publishedAt,
    channelId: v.snippet.channelId,
    channelName: v.snippet.channelTitle,
    title: v.snippet.title,
  }));
}
