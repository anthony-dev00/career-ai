import { workSimulationLogger } from "../../../logger";

const BRAVE_IMAGE_SEARCH_ENDPOINT =
  "https://api.search.brave.com/res/v1/images/search";

type BraveImageResult = {
  id?: string;
  title?: string;
  source?: string;
  thumbnail?: {
    src?: string;
  };
  properties?: {
    url?: string;
  };
  meta_url?: {
    hostname?: string;
  };
};

type BraveImageSearchResponse = {
  results?: BraveImageResult[];
};

export type BraveImage = {
  id: string;
  url: string;
  downloadUrl: string | null;
  description: string;
};

function buildQueryUrl(query: string, count: number) {
  const url = new URL(BRAVE_IMAGE_SEARCH_ENDPOINT);
  url.searchParams.set("q", query);
  url.searchParams.set("count", count.toString());
  url.searchParams.set("safesearch", "strict");
  url.searchParams.set("search_lang", "en");
  url.searchParams.set("spellcheck", "1");
  return url.toString();
}

export async function searchBraveImages(query: string, count = 5) {
  const key = process.env.BRAVE_SEARCH_API;
  if (!key) {
    workSimulationLogger.warn("BRAVE_SEARCH_API is not configured.");
    return [];
  }

  try {
    const response = await fetch(buildQueryUrl(query, count), {
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": key,
      },
    });

    if (!response.ok) {
      workSimulationLogger.error("[work-simulation][brave] Image search failed.", { status: response.status });
      return [];
    }

    const data = (await response.json()) as BraveImageSearchResponse;
    return (
      data.results
        ?.map((result, index) => {
        const url = result.properties?.url ?? result.thumbnail?.src ?? null;
        if (!url) {
          return null;
        }

        const downloadUrl = result.thumbnail?.src ?? result.properties?.url ?? null;
        const description =
          result.title?.trim() ||
          result.source ||
          result.meta_url?.hostname ||
          query;

          return {
            id: result.id || `${result.meta_url?.hostname || "brave"}-${index}`,
            url,
            downloadUrl,
            description,
          };
        })
        .filter((item): item is BraveImage => item !== null) ?? []
    );
  } catch (error) {
    workSimulationLogger.error("[work-simulation][brave] Image search failed.", { error });
    return [];
  }
}
