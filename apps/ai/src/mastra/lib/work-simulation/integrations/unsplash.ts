import { createApi } from "unsplash-js";
import nodeFetch from "node-fetch";
import { workSimulationLogger } from "../../../logger";

export type UnsplashImage = {
  id: string;
  url: string;
  description: string;
};

let unsplashClient: ReturnType<typeof createApi> | null = null;
let unsplashInitialized = false;

function getUnsplashClient() {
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

export async function searchUnsplash(query: string, perPage = 5) {
  const unsplash = getUnsplashClient();
  if (!unsplash) {
    workSimulationLogger.warn("UNSPLASH_ACCESS_KEY is not configured.");
    return [];
  }

  const result = await unsplash.search.getPhotos({ query, perPage });
  if (result.errors) {
    throw new Error(result.errors.join(", "));
  }

  return (
    result.response?.results.map((image) => ({
      id: image.id,
      url: image.urls.small,
      description: image.description || image.alt_description || query,
    })) || []
  );
}
