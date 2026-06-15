import type { z } from "zod";

import type {
  BLSSeriesDataSchema,
  BLSSeriesSchema,
  BLSApiResponseSchema,
  BLSSalaryRangeSchema,
  BLSOccupationWageDataSchema,
  BLSGrowthDataSchema,
} from "../schemas/bls";

export type BLSSeriesData = z.infer<typeof BLSSeriesDataSchema>;
export type BLSSeries = z.infer<typeof BLSSeriesSchema>;
export type BLSApiResponse = z.infer<typeof BLSApiResponseSchema>;
export type BLSSalaryRange = z.infer<typeof BLSSalaryRangeSchema>;
export type BLSOccupationWageData = z.infer<typeof BLSOccupationWageDataSchema>;
export type BLSGrowthData = z.infer<typeof BLSGrowthDataSchema>;

export interface BLSServiceConfig {
  apiKey?: string;
  baseUrl?: string;
  maxRetries?: number;
  cacheTtl?: number;
}

export interface BLSRequestError extends Error {
  status?: number;
  body?: unknown;
}
