import type { z } from "zod";

import { getCache, setCache } from "@/lib/cache";
import { logger } from "@/lib/logger";
import { getErrorStatus, wrapProviderError } from "@/lib/server/provider-errors";

import {
  BLS_BASE_URL,
  BLS_DEFAULT_MAX_RETRIES,
  BLS_DEFAULT_CACHE_TTL,
  BLS_PROVIDER_ERROR_OPTS,
  OEWS_WAGE_DATA_TYPES,
  OEWS_DATA_TYPES,
  EP_GROWTH_DATA_TYPES,
  EP_DATA_TYPES,
  BLS_UNAVAILABLE_VALUE,
  BLS_ABOVE_THRESHOLD_VALUE,
  BLS_SUCCESS_STATUS,
  BLS_MAX_SERIES_PER_REQUEST,
  BLS_REQUEST_TIMEOUT_MS,
} from "../constants";
import { readBLSError } from "../errors";
import {
  sleep,
  isRetryable,
  getRetryAfterMs,
  buildOewsSeriesId,
  buildEpSeriesId,
} from "../helpers";
import { isValidBlsCode } from "../soc-mapping";
import {
  BLSApiResponseSchema,
  BLSOccupationWageDataSchema,
  BLSGrowthDataSchema,
} from "../schemas";
import type {
  BLSServiceConfig,
  BLSSeries,
  BLSOccupationWageData,
  BLSGrowthData,
} from "../types/bls";

const SERIES_PER_OCCUPATION_WAGE = OEWS_WAGE_DATA_TYPES.length;
const OCCUPATIONS_PER_WAGE_BATCH = Math.floor(
  BLS_MAX_SERIES_PER_REQUEST / SERIES_PER_OCCUPATION_WAGE,
);

export class BLSService {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly maxRetries: number;
  private readonly cacheTtl: number;

  constructor(config: BLSServiceConfig = {}) {
    this.apiKey = config.apiKey ?? process.env.BLS_API_KEY ?? "";
    this.baseUrl = (config.baseUrl ?? BLS_BASE_URL).replace(/\/+$/, "");
    this.cacheTtl = config.cacheTtl ?? BLS_DEFAULT_CACHE_TTL;

    const configuredRetries = config.maxRetries ?? BLS_DEFAULT_MAX_RETRIES;
    if (!Number.isInteger(configuredRetries) || configuredRetries < 0) {
      throw new Error(
        `BLS maxRetries must be a non-negative integer. Received: ${configuredRetries}`,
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
        "BLS API key is required. Set BLS_API_KEY environment variable.",
      );
    }
  }

  private async request<T>(
    body: { seriesid: string[]; startyear: string; endyear: string },
    schema: z.ZodType<T>,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), BLS_REQUEST_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(this.baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...body,
          registrationkey: this.apiKey,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw await readBLSError(response);
    }

    const json = (await response.json()) as Record<string, unknown>;

    // BLS returns HTTP 200 even for logical errors — check the status field
    if (typeof json.status === "string" && json.status !== BLS_SUCCESS_STATUS) {
      throw await readBLSError(response, json);
    }

    return schema.parse(json);
  }

  private async requestWithRetry<T>(
    body: { seriesid: string[]; startyear: string; endyear: string },
    schema: z.ZodType<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await this.request(body, schema);
      } catch (error) {
        // BLS 429 is a daily quota (500/day), not a burst rate limit — retrying wastes quota
        const status = getErrorStatus(error);
        if (attempt >= this.maxRetries || status === 429 || !isRetryable(error)) {
          throw error;
        }

        const retryAfter = getRetryAfterMs(error);
        const backoff =
          retryAfter ?? 1000 * Math.pow(2, attempt) + Math.random() * 500;
        const delay = Math.min(backoff, 30_000);

        logger.warn(
          { attempt: attempt + 1, maxRetries: this.maxRetries, delayMs: delay },
          "[BLS] Request failed, retrying",
        );

        await sleep(delay);
      }
    }

    throw new Error("BLS request failed after retries.");
  }

  private async cachedRequest<T>(
    cacheKey: string,
    body: { seriesid: string[]; startyear: string; endyear: string },
    schema: z.ZodType<T>,
  ): Promise<T> {
    try {
      const raw = await getCache<unknown>(cacheKey);
      if (raw !== null) {
        const parsed = schema.safeParse(raw);
        if (parsed.success) return parsed.data;
        logger.warn({ cacheKey }, "[BLS] Cached payload failed validation, treating as miss");
      }
    } catch (err) {
      logger.warn({ cacheKey, error: String(err) }, "[BLS] Cache read failed");
    }

    const data = await this.requestWithRetry(body, schema);

    try {
      await setCache(cacheKey, data, this.cacheTtl);
    } catch (err) {
      logger.warn({ cacheKey, error: String(err) }, "[BLS] Cache write failed");
    }

    return data;
  }

  // ---------------------------------------------------------------------------
  // Series ID construction
  // ---------------------------------------------------------------------------

  private buildWageSeriesIds(blsCode: string): string[] {
    return OEWS_WAGE_DATA_TYPES.map((dt) => buildOewsSeriesId(blsCode, dt));
  }

  private buildGrowthSeriesIds(blsCode: string): string[] {
    return EP_GROWTH_DATA_TYPES.map((dt) => buildEpSeriesId(blsCode, dt));
  }

  // ---------------------------------------------------------------------------
  // Response parsing
  // ---------------------------------------------------------------------------

  private static getYearRange(): { startyear: string; endyear: string } {
    const currentYear = new Date().getFullYear();
    return {
      startyear: String(currentYear - 2),
      endyear: String(currentYear - 1),
    };
  }

  private static parseNumericValue(value: string): number | null {
    if (value === BLS_UNAVAILABLE_VALUE || value === BLS_ABOVE_THRESHOLD_VALUE) {
      return null;
    }
    const parsed = parseFloat(value);
    return Number.isNaN(parsed) ? null : parsed;
  }

  private static getLatestAnnualValue(series: BLSSeries): string | null {
    const annualPoints = series.data
      .filter((d) => d.period === "A01")
      .sort((a, b) => Number(b.year) - Number(a.year));

    return annualPoints[0]?.value ?? null;
  }

  private static findSeriesByDataType(
    series: BLSSeries[],
    dataType: string,
  ): BLSSeries | undefined {
    return series.find((s) => s.seriesID.endsWith(dataType));
  }

  private static parseWageData(
    series: BLSSeries[],
    blsCode: string,
  ): BLSOccupationWageData {
    const getValue = (dataType: string): number | null => {
      const s = BLSService.findSeriesByDataType(series, dataType);
      if (!s) return null;
      const raw = BLSService.getLatestAnnualValue(s);
      return raw !== null ? BLSService.parseNumericValue(raw) : null;
    };

    const rawMedian = getValue(OEWS_DATA_TYPES.ANNUAL_MEDIAN);
    const roundedMedian = rawMedian !== null ? Math.round(rawMedian) : null;

    const result = {
      blsCode,
      medianSalary: roundedMedian,
      salaryRange: {
        p10: getValue(OEWS_DATA_TYPES.ANNUAL_10TH),
        p25: getValue(OEWS_DATA_TYPES.ANNUAL_25TH),
        median: roundedMedian,
        p75: getValue(OEWS_DATA_TYPES.ANNUAL_75TH),
        p90: getValue(OEWS_DATA_TYPES.ANNUAL_90TH),
      },
      employment: getValue(OEWS_DATA_TYPES.EMPLOYMENT),
    };

    return BLSOccupationWageDataSchema.parse(result);
  }

  private static parseGrowthData(
    series: BLSSeries[],
    blsCode: string,
  ): BLSGrowthData {
    const growthSeries = BLSService.findSeriesByDataType(
      series,
      EP_DATA_TYPES.EMPLOYMENT_CHANGE_PERCENT,
    );
    const educationSeries = BLSService.findSeriesByDataType(
      series,
      EP_DATA_TYPES.EDUCATION_TYPICAL,
    );

    const growthRaw = growthSeries
      ? BLSService.getLatestAnnualValue(growthSeries)
      : null;
    const educationRaw = educationSeries
      ? BLSService.getLatestAnnualValue(educationSeries)
      : null;

    const result = {
      blsCode,
      growthPercent:
        growthRaw !== null ? BLSService.parseNumericValue(growthRaw) : null,
      educationTypical:
        educationRaw !== null &&
        educationRaw !== BLS_UNAVAILABLE_VALUE &&
        educationRaw !== BLS_ABOVE_THRESHOLD_VALUE
          ? educationRaw
          : null,
    };

    return BLSGrowthDataSchema.parse(result);
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  async getWageData(blsCode: string): Promise<BLSOccupationWageData> {
    if (!isValidBlsCode(blsCode)) {
      throw new Error(
        `Invalid BLS SOC code format: "${blsCode}". Expected XX-XXXX.`,
      );
    }

    const seriesIds = this.buildWageSeriesIds(blsCode);
    const { startyear, endyear } = BLSService.getYearRange();
    const cacheKey = `bls:wages:${blsCode}`;

    try {
      const response = await this.cachedRequest(
        cacheKey,
        { seriesid: seriesIds, startyear, endyear },
        BLSApiResponseSchema,
      );
      return BLSService.parseWageData(response.Results.series, blsCode);
    } catch (error) {
      throw wrapProviderError(error, BLS_PROVIDER_ERROR_OPTS);
    }
  }

  async getGrowthData(blsCode: string): Promise<BLSGrowthData> {
    if (!isValidBlsCode(blsCode)) {
      throw new Error(
        `Invalid BLS SOC code format: "${blsCode}". Expected XX-XXXX.`,
      );
    }

    const seriesIds = this.buildGrowthSeriesIds(blsCode);
    const { startyear, endyear } = BLSService.getYearRange();
    const cacheKey = `bls:growth:${blsCode}`;

    try {
      const response = await this.cachedRequest(
        cacheKey,
        { seriesid: seriesIds, startyear, endyear },
        BLSApiResponseSchema,
      );
      return BLSService.parseGrowthData(response.Results.series, blsCode);
    } catch (error) {
      throw wrapProviderError(error, BLS_PROVIDER_ERROR_OPTS);
    }
  }

  /**
   * Fetches wage data for multiple BLS occupation codes in batches.
   *
   * @returns Map of successfully fetched wage data. On batch failure, returns
   * partial results from cache and earlier successful batches. Callers should
   * check `results.has(code)` for each requested code to detect missing data.
   */
  async getMultipleWageData(
    blsCodes: string[],
  ): Promise<Map<string, BLSOccupationWageData>> {
    const results = new Map<string, BLSOccupationWageData>();

    // Validate all codes upfront
    for (const code of blsCodes) {
      if (!isValidBlsCode(code)) {
        throw new Error(
          `Invalid BLS SOC code format: "${code}". Expected XX-XXXX.`,
        );
      }
    }

    // Parallel cache reads
    const cacheResults = await Promise.allSettled(
      blsCodes.map((code) => getCache<unknown>(`bls:wages:${code}`)),
    );

    const uncached: string[] = [];
    for (let i = 0; i < blsCodes.length; i++) {
      const code = blsCodes[i];
      const result = cacheResults[i];

      if (result.status === "fulfilled" && result.value !== null) {
        const parsed = BLSApiResponseSchema.safeParse(result.value);
        if (parsed.success) {
          results.set(
            code,
            BLSService.parseWageData(parsed.data.Results.series, code),
          );
          continue;
        }
        logger.warn({ cacheKey: `bls:wages:${code}` }, "[BLS] Cached payload failed validation, treating as miss");
      } else if (result.status === "rejected") {
        logger.warn({ cacheKey: `bls:wages:${code}`, error: String(result.reason) }, "[BLS] Cache read failed");
      }

      uncached.push(code);
    }

    if (uncached.length === 0) return results;

    // Batch uncached codes (max ~8 occupations per request due to 50 series limit)
    const { startyear, endyear } = BLSService.getYearRange();

    for (
      let i = 0;
      i < uncached.length;
      i += OCCUPATIONS_PER_WAGE_BATCH
    ) {
      const batch = uncached.slice(i, i + OCCUPATIONS_PER_WAGE_BATCH);
      const allSeriesIds = batch.flatMap((code) =>
        this.buildWageSeriesIds(code),
      );

      try {
        const response = await this.requestWithRetry(
          { seriesid: allSeriesIds, startyear, endyear },
          BLSApiResponseSchema,
        );

        // Parse results and prepare cache entries
        const cacheEntries: Array<{ code: string; payload: unknown }> = [];
        for (const code of batch) {
          const occupation = code.replaceAll("-", "");
          // OEWS format: OEUM(4) + area(7) + industry(6) + occupation(6) + datatype(2)
          // Occupation starts at index 17
          const occupationSeries = response.Results.series.filter((s) =>
            s.seriesID.substring(17, 23) === occupation,
          );

          const wageData = BLSService.parseWageData(occupationSeries, code);
          results.set(code, wageData);

          cacheEntries.push({
            code,
            payload: {
              status: response.status,
              responseTime: response.responseTime,
              message: response.message,
              Results: { series: occupationSeries },
            },
          });
        }

        // Parallel cache writes
        const writeResults = await Promise.allSettled(
          cacheEntries.map(({ code, payload }) =>
            setCache(`bls:wages:${code}`, payload, this.cacheTtl),
          ),
        );
        for (let j = 0; j < writeResults.length; j++) {
          if (writeResults[j].status === "rejected") {
            const { code } = cacheEntries[j];
            logger.warn(
              { cacheKey: `bls:wages:${code}`, error: String((writeResults[j] as PromiseRejectedResult).reason) },
              "[BLS] Cache write failed",
            );
          }
        }
      } catch (error) {
        logger.error(
          { batch, error: String(error) },
          "[BLS] Batch wage fetch failed, returning partial results",
        );
        break;
      }
    }

    return results;
  }
}

// ---------------------------------------------------------------------------
// Singleton factory
// ---------------------------------------------------------------------------

let instance: BLSService | null = null;

export function getBLSService(): BLSService {
  if (!instance) {
    instance = new BLSService();
  }
  return instance;
}
