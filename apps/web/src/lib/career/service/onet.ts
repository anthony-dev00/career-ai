import type { z } from "zod";

import { getCache, setCache } from "@/lib/cache";
import { logger } from "@/lib/logger";
import { wrapProviderError } from "@/lib/server/provider-errors";

import {
  DEFAULT_BASE_URL,
  DEFAULT_MAX_RETRIES,
  DEFAULT_CACHE_TTL,
  PROVIDER_ERROR_OPTS,
} from "../constants";
import { readONetError } from "../errors";
import { sleep, isRetryable, getRetryAfterMs } from "../helpers";
import {
  ONetMnmSearchResultSchema,
  ONetElementListSchema,
  ONetEducationResponseSchema,
  ONetOccupationDetailSchema,
  ONetCareerClusterListSchema,
} from "../schemas";
import type {
  ONetServiceConfig,
  ONetMnmSearchResult,
  ONetElement,
  ONetEducationResponse,
  ONetOccupationDetail,
  ONetCareerClusterRef,
} from "../types/onet";

export class ONetService {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly maxRetries: number;
  private readonly cacheTtl: number;

  constructor(config: ONetServiceConfig = {}) {
    this.apiKey = config.apiKey ?? process.env.ONET_API_KEY ?? "";
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.cacheTtl = config.cacheTtl ?? DEFAULT_CACHE_TTL;

    // Validate maxRetries is a non-negative integer
    const configuredRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES;
    if (!Number.isInteger(configuredRetries) || configuredRetries < 0) {
      throw new Error(
        `O*NET maxRetries must be a non-negative integer. Received: ${configuredRetries}`,
      );
    }
    this.maxRetries = configuredRetries;

    this.ensureCredentials();
  }

  // ---------------------------------------------------------------------------
  // Private infrastructure
  // ---------------------------------------------------------------------------

  private ensureCredentials(): void {
    if (!this.apiKey) {
      throw new Error(
        "O*NET API key is required. Set ONET_API_KEY environment variable.",
      );
    }
  }

  private buildUrl(path: string, params?: Record<string, string>): string {
    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
      }
    }
    return url.toString();
  }

  private async request<T>(
    path: string,
    schema: z.ZodType<T>,
    params?: Record<string, string>,
  ): Promise<T> {
    const url = this.buildUrl(path, params);

    const response = await fetch(url, {
      method: "GET",
      headers: {
        "X-API-Key": this.apiKey,
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      throw await readONetError(response);
    }

    const json: unknown = await response.json();
    return schema.parse(json);
  }

  private async requestWithRetry<T>(
    path: string,
    schema: z.ZodType<T>,
    params?: Record<string, string>,
  ): Promise<T> {
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await this.request(path, schema, params);
      } catch (error) {
        if (attempt >= this.maxRetries || !isRetryable(error)) {
          throw error;
        }

        const retryAfter = getRetryAfterMs(error);
        const backoff = retryAfter ?? 1000 * Math.pow(2, attempt) + Math.random() * 500;
        const delay = Math.min(backoff, 30_000);

        logger.warn(
          { attempt: attempt + 1, maxRetries: this.maxRetries, delayMs: delay },
          "[O*NET] Request failed, retrying",
        );

        await sleep(delay);
      }
    }

    // This is unreachable but TypeScript requires a return statement.
    // The loop always either returns on success or throws on the final failed attempt.
    throw new Error("O*NET request failed after retries.");
  }

  private async cachedRequest<T>(
    cacheKey: string,
    path: string,
    schema: z.ZodType<T>,
    params?: Record<string, string>,
  ): Promise<T> {
    let cached: T | null = null;
    try {
      cached = await getCache<T>(cacheKey);
    } catch {
      // Cache read failed — proceed to API
    }
    if (cached !== null) return cached;

    const data = await this.requestWithRetry(path, schema, params);

    try {
      await setCache(cacheKey, data, this.cacheTtl);
    } catch {
      // Cache write failed — data is still returned
    }

    return data;
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  async searchOccupations(
    keyword: string,
    options?: { start?: number; end?: number },
  ): Promise<ONetMnmSearchResult> {
    const normalizedKeyword = keyword.trim().toLowerCase();
    const params: Record<string, string> = { keyword: normalizedKeyword };
    if (options?.start !== undefined) params.start = String(options.start);
    if (options?.end !== undefined) params.end = String(options.end);

    const cacheKey = `onet:search:${normalizedKeyword}:${params.start ?? ""}:${params.end ?? ""}`;

    try {
      return await this.cachedRequest(cacheKey, "/mnm/search", ONetMnmSearchResultSchema, params);
    } catch (error) {
      throw wrapProviderError(error, PROVIDER_ERROR_OPTS);
    }
  }

  async getOccupationDetails(code: string): Promise<ONetOccupationDetail> {
    const cacheKey = `onet:details:${code}`;

    try {
      return await this.cachedRequest(
        cacheKey,
        `/online/occupations/${code}/`,
        ONetOccupationDetailSchema,
      );
    } catch (error) {
      throw wrapProviderError(error, PROVIDER_ERROR_OPTS);
    }
  }

  async getSkills(code: string): Promise<ONetElement[]> {
    const cacheKey = `onet:skills:${code}`;

    try {
      const result = await this.cachedRequest(
        cacheKey,
        `/online/occupations/${code}/details/skills`,
        ONetElementListSchema,
      );
      return result.element;
    } catch (error) {
      throw wrapProviderError(error, PROVIDER_ERROR_OPTS);
    }
  }

  async getKnowledge(code: string): Promise<ONetElement[]> {
    const cacheKey = `onet:knowledge:${code}`;

    try {
      const result = await this.cachedRequest(
        cacheKey,
        `/online/occupations/${code}/details/knowledge`,
        ONetElementListSchema,
      );
      return result.element;
    } catch (error) {
      throw wrapProviderError(error, PROVIDER_ERROR_OPTS);
    }
  }

  async getAbilities(code: string): Promise<ONetElement[]> {
    const cacheKey = `onet:abilities:${code}`;

    try {
      const result = await this.cachedRequest(
        cacheKey,
        `/online/occupations/${code}/details/abilities`,
        ONetElementListSchema,
      );
      return result.element;
    } catch (error) {
      throw wrapProviderError(error, PROVIDER_ERROR_OPTS);
    }
  }

  async getCareerClusters(): Promise<ONetCareerClusterRef[]> {
    const cacheKey = "onet:clusters";

    try {
      return await this.cachedRequest(
        cacheKey,
        "/online/career_clusters/",
        ONetCareerClusterListSchema,
      );
    } catch (error) {
      throw wrapProviderError(error, PROVIDER_ERROR_OPTS);
    }
  }

  async getEducationRequirements(code: string): Promise<ONetEducationResponse> {
    const cacheKey = `onet:education:${code}`;

    try {
      return await this.cachedRequest(
        cacheKey,
        `/online/occupations/${code}/details/education`,
        ONetEducationResponseSchema,
      );
    } catch (error) {
      throw wrapProviderError(error, PROVIDER_ERROR_OPTS);
    }
  }
}

// ---------------------------------------------------------------------------
// Singleton factory
// ---------------------------------------------------------------------------

let instance: ONetService | null = null;

export function getONetService(): ONetService {
  if (!instance) {
    instance = new ONetService();
  }
  return instance;
}
