import { logger } from "@/lib/logger";

const BRAVE_IMAGE_SEARCH_ENDPOINT =
  "https://api.search.brave.com/res/v1/images/search";

type BraveThumbnail = {
  src?: string;
};

type BraveProperties = {
  url?: string;
};

type BraveMetaUrl = {
  hostname?: string;
};

type BraveImageResult = {
  id?: string;
  title?: string;
  source?: string;
  thumbnail?: BraveThumbnail;
  properties?: BraveProperties;
  meta_url?: BraveMetaUrl;
};

type BraveImageSearchResponse = {
  results?: BraveImageResult[];
};

export type BraveImage = {
  id: string;
  url: string;
  description: string;
};

function buildQueryURL(query: string, count: number): string {
  const url = new URL(BRAVE_IMAGE_SEARCH_ENDPOINT);
  url.searchParams.set("q", query);
  url.searchParams.set("count", count.toString());
  url.searchParams.set("safesearch", "strict");
  url.searchParams.set("search_lang", "en");
  url.searchParams.set("spellcheck", "1");
  return url.toString();
}

export async function searchBraveImages(
  query: string,
  count = 5
): Promise<BraveImage[]> {
  const key = process.env.BRAVE_SEARCH_API;
  if (!key) {
    logger.warn("BRAVE_SEARCH_API is not configured");
    return [];
  }

  const endpoint = buildQueryURL(query, count);

  try {
    const response = await fetch(endpoint, {
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": key,
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      logger.error({ status: response.status }, "Brave image search failed");
      return [];
    }

    const data = (await response.json()) as BraveImageSearchResponse;
    return (
      data.results
        ?.map((result, index) => {
          const url =
            result.properties?.url ??
            result.thumbnail?.src ??
            null;
          if (!url) {
            return null;
          }
          const description =
            result.title?.trim() ||
            result.source ||
            result.meta_url?.hostname ||
            query;
          return {
            id:
              result.id ||
              `${result.meta_url?.hostname || "brave"}-${index}`,
            url,
            description,
          };
        })
        .filter(
          (item): item is BraveImage => item !== null
        ) ?? []
    );
  } catch (error) {
    logger.error({ error: String(error) }, "Failed to fetch Brave image search results");
    return [];
  }
}
