import { createApi } from "unsplash-js";
import nodeFetch from "node-fetch";

import { logger } from "@/lib/logger";

export type UnsplashImage = {
  id: string;
  url: string;
  description: string;
};

let unsplashClient: ReturnType<typeof createApi> | null = null;
let unsplashInitialized = false;

function getUnsplashClient(): ReturnType<typeof createApi> | null {
  if (unsplashInitialized) {
    return unsplashClient;
  }
  unsplashInitialized = true;

  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  if (!accessKey) {
    return null;
  }

  unsplashClient = createApi({
    accessKey,
    fetch: nodeFetch as unknown as typeof fetch,
  });

  return unsplashClient;
}

export async function searchUnsplash(
  query: string,
  perPage = 5,
): Promise<UnsplashImage[]> {
  const unsplash = getUnsplashClient();
  if (!unsplash) {
    logger.warn("UNSPLASH_ACCESS_KEY is not configured");
    return [];
  }

  const result = await unsplash.search.getPhotos({ query, perPage });
  if (result.errors) throw new Error(result.errors.join(", "));

  return (
    result.response?.results.map((img) => ({
      id: img.id,
      url: img.urls.small,
      description: img.description || img.alt_description || query,
    })) || []
  );
}
