import { z } from "zod";

// ---------------------------------------------------------------------------
// BLS API v2 raw response schemas
// ---------------------------------------------------------------------------

export const BLSFootnoteSchema = z
  .object({
    code: z.string().optional(),
    text: z.string().optional(),
  })
  .passthrough();

export const BLSSeriesDataSchema = z
  .object({
    year: z.string(),
    period: z.string(),
    periodName: z.string(),
    value: z.string(),
    footnotes: z.array(BLSFootnoteSchema),
  })
  .passthrough();

export const BLSSeriesSchema = z
  .object({
    seriesID: z.string(),
    data: z.array(BLSSeriesDataSchema),
  })
  .passthrough();

export const BLSApiResponseSchema = z
  .object({
    status: z.string(),
    responseTime: z.number(),
    message: z.array(z.string()),
    Results: z.object({
      series: z.array(BLSSeriesSchema),
    }),
  })
  .passthrough();

// ---------------------------------------------------------------------------
// Transformed / parsed output schemas
// ---------------------------------------------------------------------------

export const BLSSalaryRangeSchema = z.object({
  p10: z.number().nullable(),
  p25: z.number().nullable(),
  median: z.number().nullable(),
  p75: z.number().nullable(),
  p90: z.number().nullable(),
});

export const BLSOccupationWageDataSchema = z.object({
  blsCode: z.string(),
  medianSalary: z.number().nullable(),
  salaryRange: BLSSalaryRangeSchema,
  employment: z.number().nullable(),
});

export const BLSGrowthDataSchema = z.object({
  blsCode: z.string(),
  growthPercent: z.number().nullable(),
  educationTypical: z.string().nullable(),
});
